import "server-only"
import { sql } from "@/lib/db"
import { edComboStrengthLabel } from "@/lib/ed-troche-catalog"
import { fetchIdDocument } from "@/lib/intake-id-storage"
import {
  createOlaConsult,
  createOlaPatient,
  OlaApiError,
  olaConsultPatientGuid,
  updateOlaPatient,
  uploadOlaConsultFiles,
} from "@/lib/ola/client"
import { edIntakeUsesOla, edOlaService, getOlaConfig, isOlaHandoffEnabled } from "@/lib/ola/config"
import { toUsE164 } from "@/lib/phone"
import { parseUsState, requiresSyncVisit } from "@/lib/us-states"

export type EdOlaHandoffInput = {
  submissionId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  gender: "male" | "female" | "other"
  address: string
  city: string
  state: string
  zipCode: string
  product: string
  billingPlan: string
  comboStrength: string | null
  allergies: string
  paymentOnFile: boolean
  questions: { question: string; answer: string }[]
  schedule: { scheduleStart: string; scheduleEnd: string; providerGuid: string } | null
  idFrontKey: string | null
  idBackKey: string | null
  existingPatientGuid?: string | null
}

export type EdOlaHandoffResult = {
  partnerName: "Clinician network"
  partnerStatus: string
  partnerCaseId: string | null
  patientGuid: string | null
  detail: string
}

function queued(detail: string, status = "ready_for_clinician_network"): EdOlaHandoffResult {
  return {
    partnerName: "Clinician network",
    partnerStatus: status,
    partnerCaseId: null,
    patientGuid: null,
    detail,
  }
}

function allergyList(value: string): string[] {
  const text = value.trim()
  if (!text || /^none\b/i.test(text)) return []
  return text
    .split(/[,;\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 20)
}

function isExistingUserError(error: OlaApiError): boolean {
  return error.status === 409 || error.code === "USER_ALREADY_EXISTS" || error.message.includes("USER_ALREADY_EXISTS")
}

async function storedPatientGuid(email: string): Promise<{ patientGuid: string; orderGuid: string }> {
  const [edRows, weightRows] = await Promise.all([
    sql(
      `SELECT ola_patient_guid, partner_case_id, partner_status
       FROM patient_intake
       WHERE lower(email) = lower($1)
       ORDER BY created_at DESC NULLS LAST
       LIMIT 8`,
      [email.trim()]
    ).catch(() => []),
    sql(
      `SELECT ola_patient_guid, partner_case_id, partner_status
       FROM weight_loss_intake
       WHERE lower(email) = lower($1)
       ORDER BY updated_at DESC NULLS LAST
       LIMIT 8`,
      [email.trim()]
    ).catch(() => []),
  ])

  let patientGuid = ""
  let orderGuid = ""
  for (const row of [...edRows, ...weightRows] as {
    ola_patient_guid?: unknown
    partner_case_id?: unknown
    partner_status?: unknown
  }[]) {
    const status = String(row.partner_status || "")
    const storedPatient = String(row.ola_patient_guid || "").trim()
    const caseId = String(row.partner_case_id || "").trim()
    if (!patientGuid && storedPatient) patientGuid = storedPatient
    if (!patientGuid && caseId && status !== "sent_to_clinician_network") patientGuid = caseId
    if (!orderGuid && caseId && status === "sent_to_clinician_network") orderGuid = caseId
  }
  return { patientGuid, orderGuid }
}

export async function handoffEdToOla(
  input: EdOlaHandoffInput,
  options?: { staffConfirmedPayment?: boolean }
): Promise<EdOlaHandoffResult> {
  if (!edIntakeUsesOla(input.product)) {
    return queued("Sildenafil stays queued until its own clinician-network service key is added.")
  }

  if (!options?.staffConfirmedPayment && !isOlaHandoffEnabled()) {
    return queued("Clinician network handoff is off. The intake is saved for staff.")
  }

  if (!input.paymentOnFile) {
    return queued(
      "Payment has not been received, so this intake was not sent to the clinician network.",
      "waiting_for_payment"
    )
  }

  const config = getOlaConfig()
  if (!config) {
    return queued("Clinician network credentials are missing. The intake is saved for staff.")
  }

  const state = parseUsState(input.state)
  const phone = toUsE164(input.phone)
  if (!state || !phone) {
    return queued(
      "Phone or state could not be sent to the clinician network. The intake is saved for staff.",
      "clinician_network_error"
    )
  }

  const patientInput = {
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    phone,
    dob: input.dateOfBirth,
    gender: input.gender,
    street: input.address,
    city: input.city,
    state: state.code,
    postalCode: input.zipCode,
    allergies: allergyList(input.allergies),
  }

  let patientGuid = input.existingPatientGuid?.trim() || ""
  let reusedPatient = Boolean(patientGuid)
  if (!patientGuid) {
    const stored = await storedPatientGuid(input.email)
    patientGuid = stored.patientGuid
    reusedPatient = Boolean(patientGuid)
    if (!patientGuid) {
      try {
        patientGuid = await createOlaPatient(patientInput)
        reusedPatient = false
      } catch (error) {
        const olaError = error instanceof OlaApiError ? error : null
        const duplicate = olaError ? isExistingUserError(olaError) : false
        const recovered = duplicate
          ? olaError?.patientGuid ||
            (stored.orderGuid ? await olaConsultPatientGuid(stored.orderGuid, input.email) : null)
          : null
        if (!recovered) {
          const message = olaError ? olaError.message : "Clinician network patient create failed"
          const hint = duplicate
            ? " This email already has an Ola profile, and no saved patient id was found."
            : ""
          return queued(`${message}.${hint} The intake is saved for staff.`, "clinician_network_error")
        }
        patientGuid = recovered
        reusedPatient = true
      }
    }
  }

  let profileNote = ""
  if (reusedPatient) {
    try {
      await updateOlaPatient(patientGuid, patientInput)
      profileNote = " Existing patient profile was updated."
    } catch (error) {
      const message = error instanceof OlaApiError ? error.message : "Patient update failed"
      profileNote = ` Existing patient was reused. Profile was not updated: ${message}.`
    }
  }

  const service = edOlaService(input.product, input.billingPlan, input.comboStrength)
  if (!service) {
    const missingStrength =
      input.product === "combination-troche" && !edComboStrengthLabel(input.comboStrength)
        ? " This combination order still needs a 60 mg / 12 mg or 110 mg / 22 mg strength."
        : ""
    return {
      partnerName: "Clinician network",
      partnerStatus: "waiting_for_service_key",
      partnerCaseId: patientGuid,
      patientGuid,
      detail: `Patient ${patientGuid} is ready.${profileNote}${missingStrength} This ED order still needs its own service key, so the consult was not sent.`,
    }
  }

  if (!config.pharmacy) {
    return {
      partnerName: "Clinician network",
      partnerStatus: "waiting_for_pharmacy",
      partnerCaseId: patientGuid,
      patientGuid,
      detail: `Patient ${patientGuid} is ready.${profileNote} Partner pharmacy name, address, and phone are not set, so the consult was not sent.`,
    }
  }

  const sync = requiresSyncVisit(state.code)
  if (sync && !input.schedule) {
    return {
      partnerName: "Clinician network",
      partnerStatus: "needs_video_visit",
      partnerCaseId: patientGuid,
      patientGuid,
      detail: `Patient ${patientGuid} is ready.${profileNote} This state needs a video visit time before the consult can be sent.`,
    }
  }

  let orderGuid: string
  try {
    orderGuid = await createOlaConsult({
      patientGuid,
      questions: input.questions.map((item) => ({
        question_text: item.question,
        answer: item.answer,
      })),
      serviceKey: service.serviceKey,
      sessionType: "initial",
      scheduleType: service.scheduleType,
      transactionId: input.submissionId,
      pharmacy: config.pharmacy,
      schedule: sync && input.schedule ? input.schedule : undefined,
    })
  } catch (error) {
    const message = error instanceof OlaApiError ? error.message : "Clinician network consult create failed"
    return {
      partnerName: "Clinician network",
      partnerStatus: "clinician_network_error",
      partnerCaseId: patientGuid,
      patientGuid,
      detail: `Patient ${patientGuid} is ready.${profileNote} Consult was not created: ${message}`,
    }
  }

  const files: { filename: string; contentType: string; body: Buffer }[] = []
  const uploads: [string | null | undefined, string][] = [
    [input.idFrontKey, "id-front"],
    [input.idBackKey, "id-back"],
  ]
  for (const [key, filename] of uploads) {
    if (!key) continue
    const loaded = await fetchIdDocument(key)
    if (!loaded.ok) continue
    const extension = loaded.contentType.includes("png")
      ? "png"
      : loaded.contentType.includes("pdf")
        ? "pdf"
        : "jpg"
    files.push({
      filename: `${filename}.${extension}`,
      contentType: loaded.contentType,
      body: loaded.body,
    })
  }

  let detail = `Consult ${orderGuid} created for patient ${patientGuid}.${profileNote}`
  if (files.length > 0) {
    try {
      await uploadOlaConsultFiles(orderGuid, files)
      detail += " Photo ID uploaded."
    } catch (error) {
      const message = error instanceof OlaApiError ? error.message : "ID upload failed"
      detail += ` Photo ID was not uploaded: ${message}`
    }
  } else if (input.idFrontKey || input.idBackKey) {
    detail += " Photo ID is saved here but could not be read for upload."
  }

  return {
    partnerName: "Clinician network",
    partnerStatus: "sent_to_clinician_network",
    partnerCaseId: orderGuid,
    patientGuid,
    detail,
  }
}
