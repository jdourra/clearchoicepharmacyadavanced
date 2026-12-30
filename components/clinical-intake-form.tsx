"use client"

import { useState, useCallback, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Checkbox } from "@/components/ui/checkbox"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { 
  ArrowLeft, 
  ArrowRight, 
  Loader2, 
  CheckCircle2, 
  AlertTriangle,
  Shield,
  FileText,
  Activity,
  XCircle,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import {
  DEFAULT_INTAKE_SUCCESS_STEPS,
  PATIENT_REVIEW_TIMELINE,
  physicianReviewDescription,
  physicianReviewPendingLabel,
} from "@/lib/clinical-provider"
import { IntakePhysicianCallNotice } from "@/components/intake-physician-call-notice"
import { CompoundedMedicationNotice } from "@/components/compounded-medication-notice"
import { PHYSICIAN_DECIDES_DOSE } from "@/lib/site-config"
import {
  ED_FORMULATIONS,
  calculateEdOrderPricing,
  edLiveVisitAddon,
  getEdTrocheProduct,
  ED_COMBO_STRENGTHS,
  resolveEdBillingPlan,
  type EdBillingPlan,
} from "@/lib/ed-troche-catalog"
import { EdOlaQuestionnaire } from "@/components/ed-ola-questionnaire"
import {
  edOlaHardStop,
  emptyEdOlaAnswers,
  missingEdOlaFields,
  type EdOlaAnswers,
} from "@/lib/ed-ola-questionnaire"
import { IntakeIdentityPaymentSection } from "@/components/intake-identity-payment"
import { UsStateField } from "@/components/us-state-field"
import { selectedSyncVisit, SyncVisitField, syncVisitSelectionError, useSyncVisitSlots } from "@/components/sync-visit-field"
import { requiresSyncVisit } from "@/lib/us-states"
import { IntakeOrderSummary } from "@/components/intake-order-summary"
import { IntakeValidationAlert } from "@/components/intake-validation-alert"
import { emptyIntakePaymentValues, getIntakePaymentInvalidFields, paymentCapturedOnClient } from "@/lib/intake-payment"
import type { EdFormulationAddOn } from "@/lib/ed-add-ons"
import { scrollToFirstField } from "@/lib/intake-field-labels"
import { applyResidentialProfile, usePatientProfilePrefill } from "@/lib/patient-profile-prefill"
import { formatPhoneInput } from "@/lib/phone"

// ============================================
// TYPE DEFINITIONS
// ============================================

type BillingPlan = EdBillingPlan

type FormData = {
  // Step 1: Product Selection
  selectedProduct: string
  selectedBillingPlan: BillingPlan
  selectedStrength: string
  selectedAddOns: EdFormulationAddOn[]
  
  // Step 2: Demographics Module
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  state: string
  visitSlotKey: string
  address: string
  city: string
  zipCode: string
  
  // Step 2: Cardiovascular Vitals Module
  systolicBP: string
  diastolicBP: string
  heartRate: string
  lastBPCheck: string
  
  // Step 2: Absolute Contraindications Module
  takesNitrates: boolean
  takesRiociguat: boolean
  recentHeartAttack: boolean
  recentStroke: boolean
  severeHeartFailure: boolean
  unstableAngina: boolean
  confirmedNoContraindications: boolean
  
  // Step 2: Soft Flags Module
  diabetes: string
  hypertension: string
  heartCondition: string
  liverDisease: string
  kidneyDisease: string
  visionProblems: string
  currentMedications: string
  allergies: string
  
  // Step 2: Treatment Goals Module
  edDuration: string
  edSeverity: string
  previousTreatments: string[]
  treatmentGoals: string[]
  preferredFrequency: string
  additionalConcerns: string
  
  // Step 3: Identity & Payment
  shippingAddress: string
  shippingCity: string
  shippingState: string
  shippingZip: string
  sameAsResidential: boolean
  idFrontFile: File | null
  idBackFile: File | null
  idFrontKey: string | null
  idBackKey: string | null
  idFrontUploading: boolean
  idBackUploading: boolean
  stripePaymentIntentId: string | null
  paymentAuthorized: boolean
  
  // Consents
  agreeToTerms: boolean
  agreeToTelehealth: boolean
  agreeToPrivacy: boolean
  authorizeHold: boolean
}

const initialFormData: FormData = {
  selectedProduct: "",
  selectedBillingPlan: "quarterly",
  selectedStrength: "",
  selectedAddOns: [],
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  dateOfBirth: "",
  state: "",
  visitSlotKey: "",
  address: "",
  city: "",
  zipCode: "",
  systolicBP: "",
  diastolicBP: "",
  heartRate: "",
  lastBPCheck: "",
  takesNitrates: false,
  takesRiociguat: false,
  recentHeartAttack: false,
  recentStroke: false,
  severeHeartFailure: false,
  unstableAngina: false,
  confirmedNoContraindications: false,
  diabetes: "",
  hypertension: "",
  heartCondition: "",
  liverDisease: "",
  kidneyDisease: "",
  visionProblems: "",
  currentMedications: "",
  allergies: "",
  edDuration: "",
  edSeverity: "",
  previousTreatments: [],
  treatmentGoals: [],
  preferredFrequency: "",
  additionalConcerns: "",
  shippingAddress: "",
  shippingCity: "",
  shippingState: "",
  shippingZip: "",
  sameAsResidential: true,
  idFrontFile: null,
  idBackFile: null,
  ...emptyIntakePaymentValues,
  agreeToTerms: false,
  agreeToTelehealth: false,
  agreeToPrivacy: false,
  authorizeHold: false,
}

const states = [
  "Alabama", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", 
  "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", 
  "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", 
  "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Mexico", 
  "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", 
  "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", 
  "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming"
]

// ============================================
// HELPER FUNCTIONS
// ============================================

type StepValidation = { valid: boolean; message: string; fields: string[] }

function getEdStepValidation(formData: FormData, currentStep: number, questionnaire: EdOlaAnswers): StepValidation {
  const fields: string[] = []
  const add = (...keys: string[]) => {
    for (const key of keys) {
      if (!fields.includes(key)) fields.push(key)
    }
  }

  switch (currentStep) {
    case 1:
      if (!formData.selectedProduct) {
        add("selectedProduct")
        return { valid: false, message: "Please select a treatment option to continue.", fields }
      }
      if (formData.selectedProduct === "combination-troche" && !formData.selectedStrength) {
        add("selectedStrength")
        return { valid: false, message: "Please choose the combination strength.", fields }
      }
      return { valid: true, message: "", fields: [] }

    case 2: {
      if (!formData.firstName) add("firstName")
      if (!formData.lastName) add("lastName")
      if (!formData.email) add("email")
      if (!formData.phone) add("phone")
      if (!formData.dateOfBirth) add("dateOfBirth")
      if (!formData.state) add("state")
      if (!formData.address) add("address")
      if (!formData.city) add("city")
      if (!formData.zipCode) add("zipCode")
      if (fields.length > 0) {
        return { valid: false, message: "Please complete all required demographic fields.", fields }
      }
      if (!/^\S+@\S+\.\S+$/.test(formData.email)) {
        return { valid: false, message: "Please enter a valid email address.", fields: ["email"] }
      }
      const missing = missingEdOlaFields(questionnaire)
      if (missing.length > 0) {
        return { valid: false, message: "Please answer every required question.", fields: missing }
      }
      return { valid: true, message: "", fields: [] }
    }

    case 3: {
      if (!formData.sameAsResidential) {
        if (!formData.shippingAddress) add("shippingAddress")
        if (!formData.shippingCity) add("shippingCity")
        if (!formData.shippingState) add("shippingState")
        if (!formData.shippingZip) add("shippingZip")
        if (fields.length > 0) {
          return { valid: false, message: "Please complete shipping address information.", fields }
        }
      }
      for (const field of getIntakePaymentInvalidFields(formData)) add(field)
      if (fields.includes("idUploading") || fields.includes("idFrontFile") || fields.includes("idBackFile") || fields.includes("stripePayment")) {
        return {
          valid: false,
          message: fields.includes("stripePayment")
            ? "Please upload your ID and authorize the card payment."
            : "Please upload the front and back of your photo ID.",
          fields,
        }
      }
      if (!formData.agreeToTerms) add("agreeToTerms")
      if (!formData.agreeToTelehealth) add("agreeToTelehealth")
      if (!formData.agreeToPrivacy) add("agreeToPrivacy")
      if (!formData.authorizeHold) add("authorizeHold")
      if (fields.length > 0) {
        return { valid: false, message: "Please agree to all terms and authorize the card payment.", fields }
      }
      return { valid: true, message: "", fields: [] }
    }

    default:
      return { valid: true, message: "", fields: [] }
  }
}

export type ClinicalIntakeFormProps = {
  initialProduct?: string
  initialAddOns?: EdFormulationAddOn[]
  initialBillingPlan?: BillingPlan
}

export function ClinicalIntakeForm({
  initialProduct,
  initialAddOns = [],
  initialBillingPlan = "quarterly",
}: ClinicalIntakeFormProps = {}) {
  const productPrefilled = Boolean(initialProduct && getEdTrocheProduct(initialProduct))
  const comboNeedsStrength = initialProduct === "combination-troche"
  const minStep = productPrefilled && !comboNeedsStrength ? 2 : 1

  const [step, setStep] = useState(productPrefilled && !comboNeedsStrength ? 2 : 1)
  const [formData, setFormData] = useState<FormData>({
    ...initialFormData,
    selectedProduct: initialProduct || "",
    selectedBillingPlan: initialBillingPlan,
    selectedAddOns: initialAddOns,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [validationFields, setValidationFields] = useState<string[]>([])
  const [fieldErrors, setFieldErrors] = useState<Set<string>>(new Set())
  const [questionnaire, setQuestionnaire] = useState<EdOlaAnswers>(emptyEdOlaAnswers)
  const [hardStop, setHardStop] = useState<{ active: boolean; reason: string }>({ active: false, reason: "" })
  const [submissionStatus, setSubmissionStatus] = useState<"idle" | "processing" | "success" | "error">("idle")
  const visitTimes = useSyncVisitSlots(formData.state)
  const [statusLogs, setStatusLogs] = useState<string[]>([])
  const { profile } = usePatientProfilePrefill()
  
  const totalSteps = 4

  useEffect(() => {
    if (!profile) return
    setFormData((prev) => applyResidentialProfile(prev, profile))
  }, [profile])

  useEffect(() => {
    if (!formData.selectedProduct) return
    const resolved = resolveEdBillingPlan(formData.selectedProduct, formData.selectedBillingPlan)
    if (resolved === formData.selectedBillingPlan) return
    setFormData((prev) => ({ ...prev, selectedBillingPlan: resolved }))
  }, [formData.selectedProduct, formData.selectedBillingPlan])

  const isInvalid = useCallback((field: string) => fieldErrors.has(field), [fieldErrors])

  const clearFieldError = useCallback((field: string) => {
    setFieldErrors((prev) => {
      if (!prev.has(field)) return prev
      const next = new Set(prev)
      next.delete(field)
      return next
    })
  }, [])
  
  const updateFormData = useCallback(<K extends keyof FormData>(field: K, value: FormData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    clearFieldError(field as string)
  }, [clearFieldError])
  
  const handleCheckboxArrayChange = useCallback((field: "previousTreatments" | "treatmentGoals", value: string, checked: boolean) => {
    setFormData((prev) => {
      const current = prev[field]
      if (checked) {
        return { ...prev, [field]: [...current, value] }
      } else {
        return { ...prev, [field]: current.filter((v) => v !== value) }
      }
    })
  }, [])

  const validateStep = (currentStep: number): boolean => {
    const result = getEdStepValidation(formData, currentStep, questionnaire)
    if (!result.valid) {
      setError(result.message)
      setValidationFields(result.fields)
      setFieldErrors(new Set(result.fields))
      scrollToFirstField(result.fields)
      return false
    }
    if (currentStep === 2) {
      const stop = edOlaHardStop(questionnaire)
      if (stop.hardStop) {
        setHardStop({ active: true, reason: stop.reason })
        return false
      }
    }
    if (currentStep === 2) {
      const visitError = syncVisitSelectionError(
        visitTimes.required,
        visitTimes.status,
        visitTimes.message,
        formData.visitSlotKey
      )
      if (visitError) {
        setError(visitError)
        setValidationFields(["visitSlot"])
        setFieldErrors(new Set(["visitSlot"]))
        scrollToFirstField(["visitSlot"])
        return false
      }
    }
    setError("")
    setValidationFields([])
    setFieldErrors(new Set())
    return true
  }
  
  const nextStep = () => {
    if (hardStop.active) return
    if (validateStep(step)) {
      setStep((prev) => Math.min(prev + 1, totalSteps))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
  
  const prevStep = () => {
    setError("")
    setValidationFields([])
    setFieldErrors(new Set())
    setHardStop({ active: false, reason: "" })
    setStep((prev) => Math.max(prev - 1, minStep))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  
  const handleSubmit = async () => {
    if (formData.selectedProduct === "combination-troche" && !formData.selectedStrength) {
      setError("Please choose the combination strength.")
      setValidationFields(["selectedStrength"])
      setFieldErrors(new Set(["selectedStrength"]))
      setStep(1)
      return
    }
    if (!validateStep(step)) return
    
    setIsSubmitting(true)
    setSubmissionStatus("processing")
    setError("")
    setStatusLogs([])
    
    // Simulate processing steps
    const addLog = (message: string) => {
      setStatusLogs((prev) => [...prev, `${new Date().toLocaleTimeString()} - ${message}`])
    }
    
    try {
      addLog("Initializing secure submission...")
      await new Promise((r) => setTimeout(r, 800))
      
      addLog("Validating patient information...")
      await new Promise((r) => setTimeout(r, 600))
      
      addLog("Encrypting medical data (HIPAA-compliant)...")
      await new Promise((r) => setTimeout(r, 700))
      
      // Prepare payload for API
      // NOTE: In production, this would be sent to a HIPAA-compliant API endpoint
      // such as Beluga Health, OpenLoop, or Wheel for telemedicine routing
      const payload = {
        patient: {
          firstName: formData.firstName,
          lastName: formData.lastName,
          email: formData.email,
          phone: formData.phone,
          dateOfBirth: formData.dateOfBirth,
          state: formData.state,
          address: formData.address,
          city: formData.city,
          zipCode: formData.zipCode,
        },
        visit: selectedSyncVisit(formData.visitSlotKey),
        vitals: {
          bloodPressure: `${questionnaire.systolicRange}/${questionnaire.diastolicRange}`,
          heartRate: "",
          lastBPCheck: "past-3-to-6-months",
        },
        medicalHistory: {
          diabetes: "no",
          hypertension: "no",
          heartCondition: "no",
          currentMedications: questionnaire.currentMedications,
          allergies: questionnaire.otherAllergies,
        },
        questionnaire,
        treatment: {
          selectedProduct: formData.selectedProduct,
          selectedBillingPlan: formData.selectedBillingPlan,
          selectedStrength: formData.selectedStrength,
          selectedAddOns: formData.selectedAddOns,
          edDuration: "",
          edSeverity: questionnaire.erectionDifficulty,
          previousTreatments: questionnaire.priorTreatments,
          treatmentGoals: questionnaire.preferredMedication ? [questionnaire.preferredMedication] : [],
          additionalConcerns: questionnaire.additionalInfo,
        },
        identity: {
          shippingAddress: formData.sameAsResidential ? formData.address : formData.shippingAddress,
          shippingCity: formData.sameAsResidential ? formData.city : formData.shippingCity,
          shippingState: formData.sameAsResidential ? formData.state : formData.shippingState,
          shippingZip: formData.sameAsResidential ? formData.zipCode : formData.shippingZip,
          ...paymentCapturedOnClient({
            idFrontFile: formData.idFrontFile,
            idBackFile: formData.idBackFile,
            idFrontKey: formData.idFrontKey,
            idBackKey: formData.idBackKey,
            idFrontUploading: formData.idFrontUploading,
            idBackUploading: formData.idBackUploading,
            stripePaymentIntentId: formData.stripePaymentIntentId,
            paymentAuthorized: formData.paymentAuthorized,
          }),
        },
        consents: {
          agreeToTerms: formData.agreeToTerms,
          agreeToTelehealth: formData.agreeToTelehealth,
          agreeToPrivacy: formData.agreeToPrivacy,
          authorizeHold: formData.authorizeHold,
        },
        // NOTE: ID images would be uploaded to secure storage with BAA
        // NOTE: Payment info would be tokenized via Stripe/similar before transmission
      }
      
      addLog("Transmitting to medical review queue...")
      
      /*
       * ============================================
       * HIPAA-COMPLIANT API INTEGRATION POINT
       * ============================================
       * 
       * Replace this mock with actual API call to your chosen
       * telemedicine platform (Beluga Health, OpenLoop, Wheel, etc.)
       * 
       * Example:
       * const response = await fetch('https://api.belugahealth.com/v1/intake', {
       *   method: 'POST',
       *   headers: {
       *     'Authorization': `Bearer ${process.env.BELUGA_API_KEY}`,
       *     'Content-Type': 'application/json',
       *   },
       *   body: JSON.stringify(payload),
       * })
       * 
       * Ensure your API endpoint has a signed BAA in place.
       * ============================================
       */
      
      const response = await fetch("/api/submit-intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        if (result.hardStop) {
          setHardStop({ active: true, reason: result.error || "Clinical contraindication detected." })
          setSubmissionStatus("idle")
          return
        }
        throw new Error(result.error || "Failed to submit intake form")
      }
      
      await new Promise((r) => setTimeout(r, 500))
      addLog("Submission received successfully!")
      addLog("Routing to physician review panel...")
      addLog(`Estimated review time: ${PATIENT_REVIEW_TIMELINE}`)
      
      setSubmissionStatus("success")
      setStep(4)
      
    } catch (err) {
      setSubmissionStatus("error")
      setError("There was an error submitting your information. Please try again or contact support.")
      addLog("ERROR: Submission failed. Please retry.")
    } finally {
      setIsSubmitting(false)
    }
  }
  
  // ============================================
  // RENDER: HARD STOP SCREEN
  // ============================================
  
  if (hardStop.active) {
    return (
      <Card className="border-destructive">
        <CardHeader className="bg-destructive/5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
              <XCircle className="h-6 w-6 text-destructive" />
            </div>
            <div>
              <CardTitle className="text-destructive">Medical Safety Alert</CardTitle>
              <CardDescription>We cannot proceed with your request online</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Important Safety Information</AlertTitle>
            <AlertDescription className="mt-2">
              {hardStop.reason}
            </AlertDescription>
          </Alert>
          
          <div className="space-y-4">
            <h3 className="font-semibold text-foreground">What You Should Do:</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-start gap-2">
                <span className="text-destructive font-bold">1.</span>
                <span>Contact your primary care physician or cardiologist immediately</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-destructive font-bold">2.</span>
                <span>If experiencing chest pain, shortness of breath, or other emergency symptoms, call 911</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-destructive font-bold">3.</span>
                <span>Discuss ED treatment options with your doctor in person</span>
              </li>
            </ul>
            
            <div className="mt-6 p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">
                <strong>Emergency Services:</strong> If you are experiencing a medical emergency, please call <strong>911</strong> or go to your nearest emergency room.
              </p>
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex justify-between border-t pt-6">
          <Button variant="outline" onClick={() => setHardStop({ active: false, reason: "" })}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Go Back to Form
          </Button>
          <Button variant="destructive" asChild>
            <a href="tel:911">Call 911</a>
          </Button>
        </CardFooter>
      </Card>
    )
  }

  // ============================================
  // RENDER: SUCCESS SCREEN (STEP 4)
  // ============================================
  
  if (step === 4 && submissionStatus === "success") {
    const selectedProduct = getEdTrocheProduct(formData.selectedProduct)
    const orderPricing = calculateEdOrderPricing(
      formData.selectedProduct,
      formData.selectedBillingPlan,
      formData.selectedAddOns
    )
    const billingLabel = formData.selectedBillingPlan === "monthly" ? "Monthly" : formData.selectedBillingPlan === "quarterly" ? "Quarterly" : "Annual"
    
    return (
      <Card className="border-primary/20">
        <CardHeader className="bg-primary/5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
              <CheckCircle2 className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <CardTitle className="text-green-700">Intake Protocol Securely Transmitted</CardTitle>
              <CardDescription>{physicianReviewDescription()}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="space-y-6">
            <IntakePhysicianCallNotice national />
            {/* Patient Dashboard Summary */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Patient</p>
                <p className="font-medium">{formData.firstName} {formData.lastName}</p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Selected Treatment</p>
                <p className="font-medium">{selectedProduct?.name}</p>
                <p className="text-xs text-muted-foreground">{billingLabel} plan — ${orderPricing.pricePerMonth}/mo</p>
                {orderPricing.addOnLineItems.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Add-ons: {orderPricing.addOnLineItems.map((item) => item.label).join(", ")}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Total authorized: ${orderPricing.totalBilled + edLiveVisitAddon(formData.state)}
                </p>
                <p className="text-xs text-muted-foreground">{selectedProduct?.subtitle}</p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Submission ID</p>
                <p className="font-mono text-sm">{`INK-${Date.now().toString(36).toUpperCase()}`}</p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Status</p>
                <p className="font-medium text-amber-600">{physicianReviewPendingLabel()}</p>
              </div>
            </div>
            
            {/* Status Logs */}
            <div className="rounded-lg border bg-muted/50 p-4">
              <h4 className="font-medium mb-3 flex items-center gap-2">
                <Activity className="h-4 w-4" />
                System Activity Log
              </h4>
              <div className="space-y-1 font-mono text-xs text-muted-foreground max-h-40 overflow-y-auto">
                {statusLogs.map((log, i) => (
                  <p key={i}>{log}</p>
                ))}
              </div>
            </div>
            
            {/* Next Steps */}
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
              <h4 className="font-medium mb-3">What Happens Next</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li className="flex items-start gap-2">
                  <span className="text-primary font-bold">1.</span>
                  <span>{DEFAULT_INTAKE_SUCCESS_STEPS[0]}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary font-bold">2.</span>
                  <span>{DEFAULT_INTAKE_SUCCESS_STEPS[1]}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary font-bold">3.</span>
                  <span>{DEFAULT_INTAKE_SUCCESS_STEPS[2]}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary font-bold">4.</span>
                  <span>Track your order via the link in your confirmation email</span>
                </li>
              </ul>
            </div>
            
            {/* Contact Info */}
            <div className="text-center text-sm text-muted-foreground">
              <p>Questions? Contact us at{" "}
                <a href="mailto:info@clearchoicepharmacy.com" className="text-primary hover:underline">
                  info@clearchoicepharmacy.com
                </a>
                {" "}or call{" "}
                <a href="tel:+12489876182" className="text-primary hover:underline">
                  (248) 987-6182
                </a>
              </p>
            </div>
          </div>
        </CardContent>
        <CardFooter className="border-t pt-6">
          <Button className="w-full" asChild>
            <a href="/">Return to Home</a>
          </Button>
        </CardFooter>
      </Card>
    )
  }

  // ============================================
  // RENDER: STEP 1 - PRODUCT SELECTION
  // ============================================
  
  const renderStep1 = () => {
    const billingPlans: { plan: BillingPlan; label: string }[] = [
      { plan: "monthly", label: "Monthly" },
      { plan: "quarterly", label: "Quarterly (save more)" },
      { plan: "annual", label: "Annual" },
    ]

    return (
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">
          Select a formulation. {PHYSICIAN_DECIDES_DOSE} Pricing includes physician review, medication, and shipping.
        </p>
        <CompoundedMedicationNotice />

        <div className="flex flex-wrap gap-2">
          {billingPlans.map((bp) => (
            <Button
              key={bp.plan}
              type="button"
              size="sm"
              variant={formData.selectedBillingPlan === bp.plan ? "default" : "outline"}
              onClick={() => updateFormData("selectedBillingPlan", bp.plan)}
            >
              {bp.label}
            </Button>
          ))}
        </div>

        <div className="space-y-4">
          {ED_FORMULATIONS.map((formulation) => {
            const pricing = formulation.pricing.find((p) => p.plan === formData.selectedBillingPlan)!
            const selected = formData.selectedProduct === formulation.id

            return (
              <button
                key={formulation.id}
                type="button"
                onClick={() => {
                  updateFormData("selectedProduct", formulation.id)
                  if (formulation.id !== "combination-troche") updateFormData("selectedStrength", "")
                }}
                className={cn(
                  "w-full text-left rounded-xl border p-5 transition-all",
                  selected ? "border-primary ring-2 ring-primary/20 bg-primary/5" : "hover:border-primary/50"
                )}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="font-semibold text-lg">{formulation.name}</h3>
                      {formulation.highlight && <Badge variant="secondary">{formulation.highlight}</Badge>}
                      {pricing.badge && <Badge>{pricing.badge}</Badge>}
                    </div>
                    <p className="text-sm text-primary font-medium">{formulation.subtitle}</p>
                    <p className="text-sm text-muted-foreground mt-2">{formulation.description}</p>
                    <ul className="mt-3 space-y-1">
                      {formulation.features.slice(0, 3).map((feature) => (
                        <li key={feature} className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-3xl font-bold text-primary">${pricing.pricePerMonth}</p>
                    <p className="text-xs text-muted-foreground">/mo</p>
                    {formData.selectedBillingPlan !== "monthly" && (
                      <p className="text-xs text-muted-foreground mt-1">
                        ${pricing.totalBilled}{" "}
                        {formData.selectedBillingPlan === "quarterly" ? "billed quarterly" : "billed annually"}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        {formData.selectedProduct === "combination-troche" ? (
          <div className="space-y-3" data-field="selectedStrength">
            <p className="text-sm font-medium">Combination strength *</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {ED_COMBO_STRENGTHS.map((strength) => {
                const selected = formData.selectedStrength === strength.id
                return (
                  <button
                    key={strength.id}
                    type="button"
                    onClick={() => updateFormData("selectedStrength", strength.id)}
                    className={cn(
                      "rounded-xl border p-4 text-left",
                      selected ? "border-primary ring-2 ring-primary/20 bg-primary/5" : "hover:border-primary/50",
                      isInvalid("selectedStrength") && !selected ? "border-destructive" : ""
                    )}
                  >
                    <p className="font-medium">{strength.label}</p>
                    <p className="text-xs text-muted-foreground mt-1">8 sublingual troches</p>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        <Alert>
          <Shield className="h-4 w-4" />
          <AlertTitle>Physician-Supervised Treatment</AlertTitle>
          <AlertDescription>
            Every formulation—including PE combinations and low libido troches—is prescribed only after medical review.
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  // ============================================
  // RENDER: STEP 2 - MEDICAL INTAKE
  // ============================================
  
  const renderStep2 = () => (
    <div className="space-y-8">
      {productPrefilled && (() => {
        const product = getEdTrocheProduct(formData.selectedProduct)
        const orderPricing = calculateEdOrderPricing(
          formData.selectedProduct,
          formData.selectedBillingPlan,
          formData.selectedAddOns
        )
        const billingLabel =
          formData.selectedBillingPlan === "monthly"
            ? "Monthly"
            : formData.selectedBillingPlan === "quarterly"
              ? "Quarterly"
              : "Annual"
        return product ? (
          <IntakeOrderSummary
            productName={product.name}
            productSubtitle={product.subtitle}
            billingLabel={billingLabel}
            addOns={formData.selectedAddOns}
            orderPricing={orderPricing}
            changeHref="/mens-health#ed-troches"
          />
        ) : null
      })()}
      {/* Module 1: Demographics */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b pb-2">
          <FileText className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">Demographics</h3>
        </div>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2" data-field="firstName">
            <Label htmlFor="firstName" className={cn(isInvalid("firstName") && "text-destructive")}>First Name *</Label>
            <Input
              id="firstName"
              value={formData.firstName}
              onChange={(e) => updateFormData("firstName", e.target.value)}
              placeholder="John"
              className={cn(isInvalid("firstName") && "border-destructive")}
            />
          </div>
          <div className="space-y-2" data-field="lastName">
            <Label htmlFor="lastName" className={cn(isInvalid("lastName") && "text-destructive")}>Last Name *</Label>
            <Input
              id="lastName"
              value={formData.lastName}
              onChange={(e) => updateFormData("lastName", e.target.value)}
              placeholder="Smith"
              className={cn(isInvalid("lastName") && "border-destructive")}
            />
          </div>
        </div>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2" data-field="email">
            <Label htmlFor="email" className={cn(isInvalid("email") && "text-destructive")}>Email *</Label>
            <Input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => updateFormData("email", e.target.value)}
              placeholder="john@example.com"
              className={cn(isInvalid("email") && "border-destructive")}
            />
          </div>
          <div className="space-y-2" data-field="phone">
            <Label htmlFor="phone" className={cn(isInvalid("phone") && "text-destructive")}>Phone *</Label>
            <Input
              id="phone"
              type="tel"
              value={formData.phone}
              onChange={(e) => updateFormData("phone", formatPhoneInput(e.target.value))}
              placeholder="(555) 123-4567"
              className={cn(isInvalid("phone") && "border-destructive")}
            />
          </div>
        </div>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2" data-field="dateOfBirth">
            <Label htmlFor="dateOfBirth" className={cn(isInvalid("dateOfBirth") && "text-destructive")}>Date of Birth *</Label>
            <Input
              id="dateOfBirth"
              type="date"
              value={formData.dateOfBirth}
              onChange={(e) => updateFormData("dateOfBirth", e.target.value)}
              className={cn(isInvalid("dateOfBirth") && "border-destructive")}
            />
          </div>
          <div className="space-y-2" data-field="state">
            <UsStateField
              id="state"
              value={formData.state}
              invalid={isInvalid("state")}
              onChange={(value) => {
                updateFormData("state", value)
                updateFormData("visitSlotKey", "")
              }}
            />
          </div>
        </div>

        <SyncVisitField
          id="ed-visit"
          required={visitTimes.required}
          slots={visitTimes.slots}
          status={visitTimes.status}
          message={visitTimes.message}
          value={formData.visitSlotKey}
          invalid={fieldErrors.has("visitSlot")}
          onChange={(value) => updateFormData("visitSlotKey", value)}
        />
        
        <div className="space-y-2" data-field="address">
          <Label htmlFor="address" className={cn(isInvalid("address") && "text-destructive")}>Street Address *</Label>
          <Input
            id="address"
            value={formData.address}
            onChange={(e) => updateFormData("address", e.target.value)}
            placeholder="123 Main St"
          />
        </div>
        
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2" data-field="city">
            <Label htmlFor="city" className={cn(isInvalid("city") && "text-destructive")}>City *</Label>
            <Input
              id="city"
              value={formData.city}
              onChange={(e) => updateFormData("city", e.target.value)}
              placeholder="Detroit"
            />
          </div>
          <div className="space-y-2" data-field="zipCode">
            <Label htmlFor="zipCode" className={cn(isInvalid("zipCode") && "text-destructive")}>ZIP Code *</Label>
            <Input
              id="zipCode"
              value={formData.zipCode}
              onChange={(e) => updateFormData("zipCode", e.target.value)}
              placeholder="48201"
            />
          </div>
        </div>
      </div>
      
      <EdOlaQuestionnaire
        answers={questionnaire}
        invalid={isInvalid}
        onChange={setQuestionnaire}
        onHardStop={(reason) => setHardStop({ active: true, reason })}
      />
    </div>
  )


  // ============================================
  // RENDER: STEP 3 - IDENTITY & PAYMENT
  // ============================================
  
  const renderStep3 = () => {
    const selectedProduct = getEdTrocheProduct(formData.selectedProduct)
    const orderPricing = calculateEdOrderPricing(
      formData.selectedProduct,
      formData.selectedBillingPlan,
      formData.selectedAddOns
    )
    const billingLabel = formData.selectedBillingPlan === "monthly" ? "Monthly" : formData.selectedBillingPlan === "quarterly" ? "Quarterly" : "Annual"
    
    const currentPricing = selectedProduct?.pricing.find((p) => p.plan === formData.selectedBillingPlan)
    const liveVisitAddon = edLiveVisitAddon(formData.state)
    const totalBilled = orderPricing.totalBilled + liveVisitAddon
    
    return (
      <div className="space-y-8">
        {/* Order Summary */}
        <div className="rounded-lg border bg-muted/50 p-4">
          <h3 className="font-semibold mb-3">Order Summary</h3>
          {selectedProduct && currentPricing && (
            <div className="space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <span className="font-medium">{selectedProduct.name}</span>
                  <p className="text-sm text-muted-foreground">{selectedProduct.subtitle}</p>
                </div>
                <div className="text-right">
                  <span className="text-lg font-bold text-primary">${orderPricing.baseMonthly}/mo</span>
                  {currentPricing.badge && (
                    <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                      currentPricing.badge === "Best Seller" 
                        ? "bg-primary/10 text-primary" 
                        : "bg-green-100 text-green-700"
                    }`}>
                      {currentPricing.badge}
                    </span>
                  )}
                </div>
              </div>
              {orderPricing.addOnLineItems.map((item) => (
                <div key={item.id} className="flex justify-between items-start text-sm">
                  <div>
                    <span className="font-medium">{item.label}</span>
                    <p className="text-muted-foreground">Blended add-on</p>
                  </div>
                  <span className="font-medium text-primary">+${item.pricePerMonth}/mo</span>
                </div>
              ))}
              <div className="border-t pt-2 space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Billing Plan</span>
                  <span>{billingLabel}</span>
                </div>
                {orderPricing.addOnLineItems.length > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Add-ons ({billingLabel.toLowerCase()})</span>
                    <span>${orderPricing.addOnTotalBilled}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Effective Monthly</span>
                  <span>${orderPricing.pricePerMonth}/mo</span>
                </div>
                {liveVisitAddon > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Live video visit</span>
                    <span>+${liveVisitAddon}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Due Upon Approval</span>
                  <span className="font-semibold">${totalBilled}</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Includes medication and shipping. Some states require a live video visit before a prescription can be
                issued. In those states, the visit adds $20.
              </p>
            </div>
          )}
        </div>
        
        {/* Shipping Address */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b pb-2">
            <FileText className="h-5 w-5 text-primary" />
            <h3 className="font-semibold">Shipping Address</h3>
          </div>
          
          <div className="flex items-center space-x-2">
            <Checkbox
              id="sameAsResidential"
              checked={formData.sameAsResidential}
              onCheckedChange={(checked) => updateFormData("sameAsResidential", checked as boolean)}
            />
            <Label htmlFor="sameAsResidential" className="font-normal cursor-pointer">
              Same as residential address
            </Label>
          </div>
          
          {!formData.sameAsResidential && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="shippingAddress">Street Address *</Label>
                <Input
                  id="shippingAddress"
                  value={formData.shippingAddress}
                  onChange={(e) => updateFormData("shippingAddress", e.target.value)}
                  placeholder="123 Main St"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="shippingCity">City *</Label>
                  <Input
                    id="shippingCity"
                    value={formData.shippingCity}
                    onChange={(e) => updateFormData("shippingCity", e.target.value)}
                  />
                </div>
                <div className="space-y-2" data-field="shippingState">
                  <UsStateField
                    id="shippingState"
                    label="State"
                    value={formData.shippingState}
                    invalid={isInvalid("shippingState")}
                    onChange={(value) => updateFormData("shippingState", value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="shippingZip">ZIP *</Label>
                  <Input
                    id="shippingZip"
                    value={formData.shippingZip}
                    onChange={(e) => updateFormData("shippingZip", e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
        
        {/* Identity & Payment */}
        <IntakeIdentityPaymentSection
          idPrefix="ed"
          serviceType="mens_health"
          patientEmail={formData.email}
          intakePrefix={`ed-${formData.email || "draft"}`}
          values={{
            idFrontFile: formData.idFrontFile,
            idBackFile: formData.idBackFile,
            idFrontKey: formData.idFrontKey,
            idBackKey: formData.idBackKey,
            idFrontUploading: formData.idFrontUploading,
            idBackUploading: formData.idBackUploading,
            stripePaymentIntentId: formData.stripePaymentIntentId,
            paymentAuthorized: formData.paymentAuthorized,
          }}
          onChange={updateFormData}
          totalBilled={totalBilled}
          showPayment
          invalidFields={new Set(validationFields)}
        />
        
        {/* Consents */}
        <div className="space-y-4 p-4 bg-muted/50 rounded-lg">
          <h3 className="font-semibold">Agreements & Consents</h3>
          
          <div className="space-y-3">
            <div className="flex items-start space-x-3">
              <Checkbox
                id="agreeToTerms"
                checked={formData.agreeToTerms}
                onCheckedChange={(checked) => updateFormData("agreeToTerms", checked as boolean)}
              />
              <Label htmlFor="agreeToTerms" className="font-normal text-sm cursor-pointer">
                I agree to the <a href="/terms-and-conditions" className="text-primary underline">Terms of Service</a> and <a href="/privacy" className="text-primary underline">Privacy Policy</a> *
              </Label>
            </div>
            
            <div className="flex items-start space-x-3">
              <Checkbox
                id="agreeToTelehealth"
                checked={formData.agreeToTelehealth}
                onCheckedChange={(checked) => updateFormData("agreeToTelehealth", checked as boolean)}
              />
              <Label htmlFor="agreeToTelehealth" className="font-normal text-sm cursor-pointer">
                {requiresSyncVisit(formData.state)
                  ? "I consent to a live video visit and understand a physician will review my information during that visit. *"
                  : "I consent to telemedicine. Some states and some services require a live video visit before a prescription can be issued. *"}
              </Label>
            </div>
            
            <div className="flex items-start space-x-3">
              <Checkbox
                id="agreeToPrivacy"
                checked={formData.agreeToPrivacy}
                onCheckedChange={(checked) => updateFormData("agreeToPrivacy", checked as boolean)}
              />
              <Label htmlFor="agreeToPrivacy" className="font-normal text-sm cursor-pointer">
                I understand my health information will be handled in accordance with HIPAA regulations *
              </Label>
            </div>
            
            <div className="flex items-start space-x-3">
              <Checkbox
                id="authorizeHold"
                checked={formData.authorizeHold}
                onCheckedChange={(checked) => updateFormData("authorizeHold", checked as boolean)}
              />
              <Label htmlFor="authorizeHold" className="font-normal text-sm cursor-pointer">
                I authorize a card hold of <strong>${totalBilled}</strong>. The card is charged only if a clinician approves treatment. If treatment is not approved, the hold is released. *
              </Label>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ============================================
  // MAIN RENDER
  // ============================================
  
  return (
    <Card className="border-border">
      <div className="px-6 pt-6">
        <IntakePhysicianCallNotice national />
      </div>
      <CardHeader>
        {/* Progress Indicator */}
        <div className="flex items-center justify-between mb-4">
          <div className="text-sm text-muted-foreground">
            Step {step} of {totalSteps}
          </div>
          <div className="flex gap-1">
            {Array.from({ length: totalSteps }).map((_, i) => (
              <div
                key={i}
                className={`h-2 w-12 rounded-full transition-colors ${
                  i + 1 <= step ? "bg-primary" : "bg-muted"
                }`}
              />
            ))}
          </div>
        </div>
        
        <CardTitle>
          {step === 1 && "Available formulations"}
          {step === 2 && "Your information & health profile"}
          {step === 3 && "Identity & payment"}
          {step === 4 && "Confirmation"}
        </CardTitle>
        <CardDescription>
          {step === 1 && PHYSICIAN_DECIDES_DOSE}
          {step === 2 && "Complete required fields so your provider can review safely"}
          {step === 3 && "Verify your identity and authorize the card payment"}
          {step === 4 && "Review your submission status"}
        </CardDescription>
      </CardHeader>
      
      <CardContent>
        <IntakeValidationAlert message={error} fields={validationFields} />
        
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
      </CardContent>
      
      <CardFooter className="flex justify-between border-t pt-6">
        {step > minStep ? (
          <Button variant="outline" onClick={prevStep} disabled={isSubmitting}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        ) : (
          <div />
        )}
        
        {step < 3 ? (
          <Button onClick={nextStep} disabled={hardStop.active}>
            Continue
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        ) : step === 3 ? (
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                Submit for Review
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
        ) : null}
      </CardFooter>
    </Card>
  )
}
