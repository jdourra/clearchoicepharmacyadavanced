import { NextRequest, NextResponse } from "next/server"
import { sql } from "@/lib/db"
import { ED_PRODUCT_LABELS, calculateEdOrderPricing, edLiveVisitAddon, type EdBillingPlan } from "@/lib/ed-troche-catalog"
import { formatEdAddOnsWithPricing, parseEdAddOns, type EdFormulationAddOn } from "@/lib/ed-add-ons"
import { requireIntakePaymentSubmission, type IntakePaymentMetadata } from "@/lib/intake-payment"
import { paymentStatusFromHold } from "@/lib/intake-payment-status"
import { verifyPaymentHoldReady } from "@/lib/stripe-server"
import { STANDARD_INTAKE_STATUS } from "@/lib/telehealth/intake-status"
import { PRIMARY_PHYSICIAN } from "@/lib/clinical-provider"
import { requireUsState } from "@/lib/us-states"
import { confirmSyncVisit, parseSyncVisit } from "@/lib/sync-visit"
import { linkIntakePatientAndPayment } from "@/lib/ensure-patient-from-intake"
import {
  edOlaHardStop,
  formatEdOlaSummary,
  missingEdOlaFields,
  type EdOlaAnswers,
} from "@/lib/ed-ola-questionnaire"

/**
 * Patient Intake API Route
 *
 * Handles ED troche intake submissions: validates clinical hard-stops,
 * persists to patient_intake, and queues for telehealth partner review.
 */

type ClinicalIntakePayload = {
  patientInfo: {
    firstName: string
    lastName: string
    email: string
    phone: string
    dateOfBirth: string
    state: string
    address: string
    city: string
    zipCode: string
  }
  vitals: {
    systolicBP: string
    diastolicBP: string
    heartRate: string
    lastBPCheck: string
  }
  contraindications: {
    takesNitrates: boolean
    takesRiociguat: boolean
    recentHeartAttack: boolean
    recentStroke: boolean
    severeHeartFailure: boolean
    unstableAngina: boolean
  }
  medicalHistory: {
    diabetes: string
    hypertension: string
    heartCondition: string
    liverDisease: string
    kidneyDisease: string
    visionProblems: string
    currentMedications: string
    allergies: string
  }
  treatmentInfo: {
    selectedProduct: string
    selectedBillingPlan: EdBillingPlan
    selectedAddOns?: EdFormulationAddOn[]
    edDuration: string
    edSeverity: string
    previousTreatments: string[]
    treatmentGoals: string[]
    preferredFrequency: string
    additionalConcerns: string
  }
  identity: {
    shippingAddress: string
    shippingCity: string
    shippingState: string
    shippingZip: string
    idFrontUploaded: boolean
    idBackUploaded: boolean
    paymentOnFile?: boolean
    stripePaymentIntentId?: string | null
    idFrontKey?: string | null
    idBackKey?: string | null
  }
  consents: {
    agreeToTerms: boolean
    agreeToTelehealth: boolean
    agreeToPrivacy: boolean
    authorizeHold: boolean
    acknowledgePayAtPharmacy?: boolean
  }
}

function formatClinicalSummary(data: ClinicalIntakePayload, rawQuestionnaireSummary = ""): string {
  const riskFlags: string[] = []

  if (data.medicalHistory.diabetes === "yes") riskFlags.push("Diabetes")
  if (data.medicalHistory.hypertension === "yes") riskFlags.push("Hypertension")
  if (data.medicalHistory.heartCondition === "yes") riskFlags.push("Heart Condition")
  if (data.medicalHistory.liverDisease === "yes") riskFlags.push("Liver Disease")
  if (data.medicalHistory.kidneyDisease === "yes") riskFlags.push("Kidney Disease")
  if (data.medicalHistory.visionProblems === "yes") riskFlags.push("Vision Problems")

  const billingPlan = data.treatmentInfo.selectedBillingPlan || "quarterly"
  const orderPricing = calculateEdOrderPricing(
    data.treatmentInfo.selectedProduct,
    billingPlan,
    data.treatmentInfo.selectedAddOns || []
  )
  const liveVisitAddon = edLiveVisitAddon(data.patientInfo.state)
  const totalAuthorized = orderPricing.totalBilled + liveVisitAddon

  return `
═══════════════════════════════════════════════════════════════════════════════
                    CLINICAL INTAKE - CLEAR CHOICE PHARMACY
═══════════════════════════════════════════════════════════════════════════════
Submitted: ${new Date().toISOString()}
Status: PENDING PHYSICIAN REVIEW
Priority: ${riskFlags.length > 0 ? "ELEVATED - Review Soft Flags" : "STANDARD"}

───────────────────────────────────────────────────────────────────────────────
                              PATIENT DEMOGRAPHICS
───────────────────────────────────────────────────────────────────────────────
Name:           ${data.patientInfo.firstName} ${data.patientInfo.lastName}
DOB:            ${data.patientInfo.dateOfBirth}
Email:          ${data.patientInfo.email}
Phone:          ${data.patientInfo.phone}
State:          ${data.patientInfo.state}
Address:        ${data.patientInfo.address}, ${data.patientInfo.city}, ${data.patientInfo.state} ${data.patientInfo.zipCode}

───────────────────────────────────────────────────────────────────────────────
                            CARDIOVASCULAR VITALS
───────────────────────────────────────────────────────────────────────────────
Blood Pressure: ${data.vitals.systolicBP}/${data.vitals.diastolicBP} mmHg
Heart Rate:     ${data.vitals.heartRate} bpm
Last BP Check:  ${data.vitals.lastBPCheck}

───────────────────────────────────────────────────────────────────────────────
                    CONTRAINDICATION SCREENING (All must be NO)
───────────────────────────────────────────────────────────────────────────────
Nitrates:           ${data.contraindications.takesNitrates ? "⚠️ YES - HARD STOP" : "✓ No"}
Riociguat:          ${data.contraindications.takesRiociguat ? "⚠️ YES - HARD STOP" : "✓ No"}
Recent MI:          ${data.contraindications.recentHeartAttack ? "⚠️ YES - HARD STOP" : "✓ No"}
Recent Stroke:      ${data.contraindications.recentStroke ? "⚠️ YES - HARD STOP" : "✓ No"}
Severe CHF:         ${data.contraindications.severeHeartFailure ? "⚠️ YES - HARD STOP" : "✓ No"}
Unstable Angina:    ${data.contraindications.unstableAngina ? "⚠️ YES - HARD STOP" : "✓ No"}

───────────────────────────────────────────────────────────────────────────────
                          MEDICAL HISTORY (Soft Flags)
───────────────────────────────────────────────────────────────────────────────
${riskFlags.length > 0 ? `⚠️ FLAGS PRESENT: ${riskFlags.join(", ")}` : "✓ No significant flags"}

Diabetes:           ${data.medicalHistory.diabetes}
Hypertension:       ${data.medicalHistory.hypertension}
Heart Condition:    ${data.medicalHistory.heartCondition}
Liver Disease:      ${data.medicalHistory.liverDisease}
Kidney Disease:     ${data.medicalHistory.kidneyDisease}
Vision Problems:    ${data.medicalHistory.visionProblems}

Current Medications:
${data.medicalHistory.currentMedications || "None reported"}

Known Allergies:
${data.medicalHistory.allergies || "None reported"}

───────────────────────────────────────────────────────────────────────────────
                           TREATMENT INFORMATION
───────────────────────────────────────────────────────────────────────────────
Selected Product:       ${ED_PRODUCT_LABELS[data.treatmentInfo.selectedProduct] || data.treatmentInfo.selectedProduct}
Billing Plan:           ${billingPlan}
Optional Add-Ons:       ${formatEdAddOnsWithPricing(data.treatmentInfo.selectedAddOns || [], billingPlan)}
Effective Monthly:      $${orderPricing.pricePerMonth}/mo
Live visit add-on:      ${liveVisitAddon > 0 ? `$${liveVisitAddon}` : "None"}
Total Authorized:       $${totalAuthorized}
ED Duration:            ${data.treatmentInfo.edDuration}
ED Severity:            ${data.treatmentInfo.edSeverity}
Preferred Frequency:    ${data.treatmentInfo.preferredFrequency}
Previous Treatments:    ${data.treatmentInfo.previousTreatments.join(", ") || "None"}
Treatment Goals:        ${data.treatmentInfo.treatmentGoals.join(", ") || "Not specified"}

Additional Concerns:
${data.treatmentInfo.additionalConcerns || "None"}

───────────────────────────────────────────────────────────────────────────────
                     ED QUESTIONNAIRE (OLA PROTOCOL)
───────────────────────────────────────────────────────────────────────────────
${typeof rawQuestionnaireSummary === "string" ? rawQuestionnaireSummary : "Not provided"}

───────────────────────────────────────────────────────────────────────────────
                          IDENTITY VERIFICATION
───────────────────────────────────────────────────────────────────────────────
Shipping Address:   ${data.identity.shippingAddress}, ${data.identity.shippingCity}, ${data.identity.shippingState} ${data.identity.shippingZip}
ID Front Uploaded:  ${data.identity.idFrontUploaded ? "✓ Yes" : "✗ No"}
ID Back Uploaded:   ${data.identity.idBackUploaded ? "✓ Yes" : "✗ No"}

───────────────────────────────────────────────────────────────────────────────
                              PATIENT CONSENTS
───────────────────────────────────────────────────────────────────────────────
Terms of Service:       ${data.consents.agreeToTerms ? "✓ Agreed" : "✗ Not Agreed"}
Telehealth Consent:     ${data.consents.agreeToTelehealth ? "✓ Agreed" : "✗ Not Agreed"}
HIPAA Acknowledgment:   ${data.consents.agreeToPrivacy ? "✓ Agreed" : "✗ Not Agreed"}
Payment Authorization:  ${data.consents.authorizeHold ? "✓ Authorized" : "✗ Not Authorized"}

═══════════════════════════════════════════════════════════════════════════════
`
}

export async function POST(request: NextRequest) {
  try {
    const rawData = await request.json()

    const data: ClinicalIntakePayload = {
      patientInfo: {
        firstName: rawData.patient?.firstName || "",
        lastName: rawData.patient?.lastName || "",
        email: rawData.patient?.email || "",
        phone: rawData.patient?.phone || "",
        dateOfBirth: rawData.patient?.dateOfBirth || "",
        state: rawData.patient?.state || "",
        address: rawData.patient?.address || "",
        city: rawData.patient?.city || "",
        zipCode: rawData.patient?.zipCode || "",
      },
      vitals: {
        systolicBP: rawData.vitals?.bloodPressure?.split("/")[0] || "",
        diastolicBP: rawData.vitals?.bloodPressure?.split("/")[1] || "",
        heartRate: rawData.vitals?.heartRate || "",
        lastBPCheck: rawData.vitals?.lastBPCheck || "",
      },
      contraindications: {
        takesNitrates: rawData.contraindications?.takesNitrates || false,
        takesRiociguat: rawData.contraindications?.takesRiociguat || false,
        recentHeartAttack: rawData.contraindications?.recentHeartAttack || false,
        recentStroke: rawData.contraindications?.recentStroke || false,
        severeHeartFailure: rawData.contraindications?.severeHeartFailure || false,
        unstableAngina: rawData.contraindications?.unstableAngina || false,
      },
      medicalHistory: {
        diabetes: rawData.medicalHistory?.diabetes || "no",
        hypertension: rawData.medicalHistory?.hypertension || "no",
        heartCondition: rawData.medicalHistory?.heartCondition || "no",
        liverDisease: rawData.medicalHistory?.liverDisease || "no",
        kidneyDisease: rawData.medicalHistory?.kidneyDisease || "no",
        visionProblems: rawData.medicalHistory?.visionProblems || "no",
        currentMedications: rawData.medicalHistory?.currentMedications || "",
        allergies: rawData.medicalHistory?.allergies || "",
      },
      treatmentInfo: {
        selectedProduct: rawData.treatment?.selectedProduct || "",
        selectedBillingPlan: (rawData.treatment?.selectedBillingPlan || "quarterly") as EdBillingPlan,
        selectedAddOns: parseEdAddOns(
          Array.isArray(rawData.treatment?.selectedAddOns)
            ? (rawData.treatment.selectedAddOns as string[]).join(",")
            : typeof rawData.treatment?.selectedAddOns === "string"
              ? rawData.treatment.selectedAddOns
              : undefined
        ),
        edDuration: rawData.treatment?.edDuration || "",
        edSeverity: rawData.treatment?.edSeverity || "",
        previousTreatments: rawData.treatment?.previousTreatments || [],
        treatmentGoals: rawData.treatment?.treatmentGoals || [],
        preferredFrequency: rawData.treatment?.preferredFrequency || "",
        additionalConcerns: rawData.treatment?.additionalConcerns || "",
      },
      identity: {
        shippingAddress: rawData.identity?.shippingAddress || rawData.patient?.address || "",
        shippingCity: rawData.identity?.shippingCity || rawData.patient?.city || "",
        shippingState: rawData.identity?.shippingState || rawData.patient?.state || "",
        shippingZip: rawData.identity?.shippingZip || rawData.patient?.zipCode || "",
        idFrontUploaded: rawData.identity?.idFrontUploaded || false,
        idBackUploaded: rawData.identity?.idBackUploaded || false,
        paymentOnFile: rawData.identity?.paymentOnFile || false,
        stripePaymentIntentId: rawData.identity?.stripePaymentIntentId || null,
        idFrontKey: rawData.identity?.idFrontKey || null,
        idBackKey: rawData.identity?.idBackKey || null,
      },
      consents: {
        agreeToTerms: rawData.consents?.agreeToTerms || false,
        agreeToTelehealth: rawData.consents?.agreeToTelehealth || false,
        agreeToPrivacy: rawData.consents?.agreeToPrivacy || false,
        authorizeHold: false,
        acknowledgePayAtPharmacy:
          rawData.consents?.acknowledgePayAtPharmacy || rawData.consents?.authorizeHold || false,
      },
    }

    if (!data.patientInfo.firstName || !data.patientInfo.lastName || !data.patientInfo.email) {
      return NextResponse.json({ error: "Missing required patient information" }, { status: 400 })
    }

    const stateError =
      requireUsState(data.patientInfo.state, "Patient state") ||
      requireUsState(data.identity.shippingState, "Shipping state")
    if (stateError) {
      return NextResponse.json({ error: stateError }, { status: 400 })
    }

    const visit = parseSyncVisit(rawData.visit)
    const visitCheck = await confirmSyncVisit(data.patientInfo.state, visit)
    if (!visitCheck.ok) {
      return NextResponse.json({ error: visitCheck.error }, { status: visitCheck.status })
    }

    const emailRegex = /^\S+@\S+\.\S+$/
    if (!emailRegex.test(data.patientInfo.email)) {
      return NextResponse.json({ error: "Invalid email format" }, { status: 400 })
    }

    const paymentError = requireIntakePaymentSubmission(data.consents, data.identity as IntakePaymentMetadata)
    if (paymentError) {
      return NextResponse.json({ error: paymentError }, { status: 400 })
    }
    const stripeCheck = await verifyPaymentHoldReady(data.identity.stripePaymentIntentId || "")
    if (!stripeCheck.ok) {
      return NextResponse.json({ error: stripeCheck.error || "Payment not authorized" }, { status: 400 })
    }

    const questionnaire = rawData.questionnaire as EdOlaAnswers | undefined
    if (!questionnaire || missingEdOlaFields(questionnaire).length > 0) {
      return NextResponse.json({ error: "Please answer every required question." }, { status: 400 })
    }
    const questionnaireStop = edOlaHardStop(questionnaire)
    if (questionnaireStop.hardStop) {
      return NextResponse.json({ error: questionnaireStop.reason, hardStop: true }, { status: 422 })
    }
    const questionnaireSummary = formatEdOlaSummary(questionnaire)

    const hasHardStop =
      data.contraindications.takesNitrates ||
      data.contraindications.takesRiociguat ||
      data.contraindications.recentHeartAttack ||
      data.contraindications.recentStroke ||
      data.contraindications.severeHeartFailure ||
      data.contraindications.unstableAngina

    if (hasHardStop) {
      return NextResponse.json(
        {
          error:
            "Clinical contraindication detected. Asynchronous prescription is not safe. Please seek in-person cardiology care.",
          hardStop: true,
        },
        { status: 422 }
      )
    }

    const systolic = parseInt(data.vitals.systolicBP || "0")
    const diastolic = parseInt(data.vitals.diastolicBP || "0")

    if (systolic > 0 && diastolic > 0) {
      if (systolic < 90 || diastolic < 50 || systolic > 170 || diastolic > 100) {
        return NextResponse.json(
          {
            error: "Blood pressure outside safe treatment range. Please seek immediate medical evaluation.",
            hardStop: true,
          },
          { status: 422 }
        )
      }
    }

    const submissionId = `CCR-${Date.now().toString(36).toUpperCase()}`

    try {
      await sql(
        `INSERT INTO patient_intake (
          id, first_name, last_name, email, phone, date_of_birth, state, address, city, zip_code,
          systolic_bp, diastolic_bp, heart_rate, last_bp_check,
          diabetes, hypertension, heart_condition, liver_disease, kidney_disease, vision_problems,
          current_medications, allergies,
          selected_product, selected_billing_plan, ed_duration, ed_severity,
          previous_treatments, treatment_goals,
          shipping_address, shipping_city, shipping_state, shipping_zip,
          status, stripe_payment_intent_id, id_front_key, id_back_key, partner_name, partner_status
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14,
          $15, $16, $17, $18, $19, $20,
          $21, $22,
          $23, $24, $25, $26,
          $27::jsonb, $28::jsonb,
          $29, $30, $31, $32, $33, $34, $35, $36, $37, $38
        )`,
        [
          submissionId,
          data.patientInfo.firstName,
          data.patientInfo.lastName,
          data.patientInfo.email,
          data.patientInfo.phone,
          data.patientInfo.dateOfBirth,
          data.patientInfo.state,
          data.patientInfo.address,
          data.patientInfo.city,
          data.patientInfo.zipCode,
          questionnaire.systolicRange || data.vitals.systolicBP,
          questionnaire.diastolicRange || data.vitals.diastolicBP,
          data.vitals.heartRate,
          data.vitals.lastBPCheck,
          data.medicalHistory.diabetes,
          data.medicalHistory.hypertension,
          data.medicalHistory.heartCondition,
          data.medicalHistory.liverDisease,
          data.medicalHistory.kidneyDisease,
          data.medicalHistory.visionProblems,
          questionnaire.currentMedications,
          questionnaire.otherAllergies,
          data.treatmentInfo.selectedProduct,
          rawData.treatment?.selectedBillingPlan || "",
          data.treatmentInfo.edDuration,
          data.treatmentInfo.edSeverity,
          JSON.stringify(data.treatmentInfo.previousTreatments),
          JSON.stringify(data.treatmentInfo.treatmentGoals),
          data.identity.shippingAddress,
          data.identity.shippingCity,
          data.identity.shippingState,
          data.identity.shippingZip,
          STANDARD_INTAKE_STATUS.pending,
          null,
          data.identity.idFrontKey,
          data.identity.idBackKey,
          "Clinician network",
          "waiting_for_payment",
        ]
      )
      await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ed_questionnaire JSONB`, [])
      await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ed_questionnaire_summary TEXT`, [])
      await sql(
        `UPDATE patient_intake SET ed_questionnaire = $2::jsonb, ed_questionnaire_summary = $3 WHERE id = $1`,
        [submissionId, JSON.stringify(questionnaire), questionnaireSummary]
      )
      if (visit) {
        await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS visit_schedule JSONB`, [])
        await sql(`UPDATE patient_intake SET visit_schedule = $2::jsonb WHERE id = $1`, [
          submissionId,
          JSON.stringify(visit),
        ])
      }
    } catch (dbError) {
      console.error("Failed to persist intake to database:", dbError)
      return NextResponse.json(
        { error: "Failed to save your submission. Please try again." },
        { status: 500 }
      )
    }

    await linkIntakePatientAndPayment({
      table: "patient_intake",
      intakeId: submissionId,
      identity: {
        email: data.patientInfo.email,
        firstName: data.patientInfo.firstName,
        lastName: data.patientInfo.lastName,
        phone: data.patientInfo.phone,
        dateOfBirth: data.patientInfo.dateOfBirth,
        address: data.patientInfo.address,
        city: data.patientInfo.city,
        state: data.patientInfo.state,
        zip: data.patientInfo.zipCode,
      },
      stripePaymentIntentId: data.identity.stripePaymentIntentId,
      paymentStatus: paymentStatusFromHold(data.identity.stripePaymentIntentId),
    })

    return NextResponse.json(
      {
        success: true,
        message: `Your intake is saved. A licensed clinician reviews it after the card authorization.`,
        submissionId,
        estimatedReviewTime: PRIMARY_PHYSICIAN.reviewSla,
      },
      { status: 200 }
    )
  } catch (error) {
    console.error("Error processing clinical intake:", error)
    return NextResponse.json(
      { error: "Failed to process clinical submission. Please try again." },
      { status: 500 }
    )
  }
}
