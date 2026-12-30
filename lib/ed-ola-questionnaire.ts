/** Ola erectile-dysfunction initial questionnaire. Hard stops follow the clinical protocol. */

export type EdOlaAnswers = {
  sexAtBirth: "" | "male" | "female"
  heightFeet: string
  heightInches: string
  weightLbs: string
  answersComplete: "" | "yes" | "no"
  erectionDifficulty: string
  morningErections: string
  priorTreatments: string[]
  priorEffectiveness: string
  physicalExam3Years: "" | "yes" | "no"
  systolicRange: string
  diastolicRange: string
  cardiacHistory: string[]
  penileFindings: string[]
  medicalHistory: string[]
  nitrateMedications: string[]
  recreationalDrugs: string[]
  pde5Allergy: "" | "yes" | "no"
  otherAllergies: string
  currentMedications: string
  preferredMedication: string
  medicalConditions: string
  additionalInfo: string
}

export const emptyEdOlaAnswers = (): EdOlaAnswers => ({
  sexAtBirth: "",
  heightFeet: "",
  heightInches: "",
  weightLbs: "",
  answersComplete: "",
  erectionDifficulty: "",
  morningErections: "",
  priorTreatments: [],
  priorEffectiveness: "",
  physicalExam3Years: "",
  systolicRange: "",
  diastolicRange: "",
  cardiacHistory: [],
  penileFindings: [],
  medicalHistory: [],
  nitrateMedications: [],
  recreationalDrugs: [],
  pde5Allergy: "",
  otherAllergies: "",
  currentMedications: "",
  preferredMedication: "",
  medicalConditions: "",
  additionalInfo: "",
})

const NONE = "none"

export const ED_OLA_OPTIONS = {
  erectionDifficulty: [
    ["every-time", "Every time"],
    ["more-than-half", "More than half the time"],
    ["occasionally", "Occasionally"],
    ["rarely", "Rarely"],
    ["never", "Never"],
  ],
  morningErections: [
    ["regularly", "Regularly"],
    ["sometimes", "Sometimes"],
    ["rarely", "Rarely"],
    ["never", "Never"],
  ],
  priorTreatments: [
    ["sildenafil", "Viagra (sildenafil)"],
    ["tadalafil", "Cialis (tadalafil)"],
    ["vardenafil", "Levitra (vardenafil)"],
    ["staxyn", "Staxyn (vardenafil)"],
    ["other", "A medication or supplement which is not listed here"],
    ["procedure", "Treatment such as penile surgery, penile injections, penile vacuum pump, or prosthesis"],
    [NONE, "None of the above"],
  ],
  priorEffectiveness: [
    ["ineffective", "Ineffective"],
    ["mild", "Mildly effective"],
    ["moderate", "Moderately effective"],
    ["full", "Fully effective"],
  ],
  systolic: [
    ["under-90", "Under 90"],
    ["91-119", "91–119"],
    ["120-139", "120–139"],
    ["140-149", "140–149"],
    ["150-159", "150–159"],
    ["over-160", "Over 160"],
    ["unknown", "I don't know"],
  ],
  diastolic: [
    ["under-60", "Under 60"],
    ["61-70", "61–70"],
    ["71-80", "71–80"],
    ["81-90", "81–90"],
    ["over-90", "Over 90"],
    ["unknown", "I don't know"],
  ],
  cardiacHistory: [
    ["advised-no-sex", "You have been advised by a clinician not to have sex (for any reason)"],
    ["recent-cardiac", "A prior heart attack, stroke, or heart failure in the past 12 months"],
    ["clotting", "Any clotting or bleeding disorder"],
    ["severe-hypotension", "Severe low blood pressure (less than 90/60)"],
    ["sickle", "Sickle cell anemia, myeloma, or leukemia"],
    ["eye", "Retinitis pigmentosa or anterior ischemic optic neuropathy"],
    ["pulmonary-htn", "Pulmonary hypertension"],
    [NONE, "No, I have never had any of these conditions"],
  ],
  penileFindings: [
    ["curve", "A marked curve or bend in the penis that interferes with sex, or Peyronie's disease"],
    ["tight-foreskin", "Foreskin that is too tight"],
    ["priapism", "Prolonged erections lasting longer than four (4) hours"],
    ["fibrous", "Fibrous tissue in the penis (lumps and bumps under the skin that feel hard)"],
    ["pain", "Pain with erections or with ejaculation"],
    [NONE, "None of these apply to me"],
  ],
  medicalHistory: [
    ["pelvic-surgery", "Surgery or radiation to the prostate or pelvis"],
    ["neuro", "Multiple sclerosis (MS) or similar disease, spinal injuries or paralysis, or neurological diseases"],
    ["kidney", "Kidney transplant or any condition affecting the kidney"],
    ["liver", "Liver disease characterized by abnormal liver labs"],
    ["ulcer", "Stomach, intestinal, or bowel ulcers"],
    ["cancer", "Prostate or bladder cancer"],
    ["heart", "Heart arrhythmia, chest pain, heart attack, or stroke"],
    ["ibd", "Inflammatory bowel disease such as Crohn's or ulcerative colitis"],
    ["heart-structure", "Any acquired, congenital, or developmental abnormality of the heart, including heart murmurs"],
    ["dizziness", "Unexplained dizziness, fainting, or lightheadedness"],
    [NONE, "No, I have never had any of these conditions"],
  ],
  nitrateMedications: [
    ["isosorbide", "Isosorbide dinitrate, Imdur"],
    ["nitroglycerin", "Nitroglycerin patch, ointment, oral, or spray (Nitro-Bid, Nitro-Dur)"],
    ["nitric-oxide", "Supplements that boost nitric oxide"],
    [NONE, "No, I have never used any of these"],
  ],
  recreationalDrugs: [
    ["meth", "Methamphetamines or amphetamines (crystal meth)"],
    ["amyl", "Amyl nitrate or butyl nitrate"],
    ["cocaine", "Cocaine"],
    ["poppers", "Poppers or Rush"],
    ["mdma", "Molly (MDMA, ecstasy)"],
    ["other", "Other drug, or a prescription medicine not used as a clinician directed"],
    [NONE, "No, I have not used any of these drugs in the past 6 months"],
  ],
  preferredMedication: [
    ["sildenafil", "Sildenafil (generic Viagra)"],
    ["tadalafil-prn", "As-needed tadalafil (generic Cialis)"],
    ["tadalafil-daily", "Daily tadalafil (generic Cialis)"],
  ],
} as const

function labelFor(options: readonly (readonly [string, string])[], value: string): string {
  return options.find(([id]) => id === value)?.[1] ?? value
}

function labelsFor(options: readonly (readonly [string, string])[], values: string[]): string {
  if (values.length === 0) return "Not answered"
  return values.map((value) => labelFor(options, value)).join("; ")
}

export function toggleExclusiveChoice(current: string[], value: string, checked: boolean): string[] {
  if (!checked) return current.filter((item) => item !== value)
  if (value === NONE) return [NONE]
  return [...current.filter((item) => item !== NONE && item !== value), value]
}

function selectedExceptNone(values: string[]): boolean {
  return values.some((value) => value !== NONE)
}

export function edOlaHardStop(answers: EdOlaAnswers): { hardStop: boolean; reason: string } {
  if (answers.sexAtBirth === "female") {
    return {
      hardStop: true,
      reason: "This erectile dysfunction intake is only for patients whose sex assigned at birth is male.",
    }
  }
  if (answers.answersComplete === "no") {
    return {
      hardStop: true,
      reason:
        "A clinician can only review this intake when every question is answered completely and accurately.",
    }
  }
  if (answers.erectionDifficulty === "never") {
    return {
      hardStop: true,
      reason: "This intake is for patients who have difficulty getting or keeping an erection firm enough for penetration.",
    }
  }
  if (answers.morningErections === "regularly") {
    return {
      hardStop: true,
      reason:
        "Regular night-time and morning erections mean this intake cannot continue online. Please see a clinician in person.",
    }
  }
  if (answers.priorTreatments.includes("procedure")) {
    return {
      hardStop: true,
      reason:
        "A history of penile surgery, injections, a vacuum pump, or a prosthesis means this intake cannot continue online.",
    }
  }
  if (answers.physicalExam3Years === "no") {
    return {
      hardStop: true,
      reason: "A physical exam with a healthcare provider in the past 3 years is required before this intake can continue.",
    }
  }
  if (["under-90", "150-159", "over-160", "unknown"].includes(answers.systolicRange)) {
    return {
      hardStop: true,
      reason:
        answers.systolicRange === "unknown"
          ? "Please measure your blood pressure and return with the reading. A recent systolic reading is required."
          : "Your systolic blood pressure is outside the range for online erectile dysfunction treatment.",
    }
  }
  if (["under-60", "over-90", "unknown"].includes(answers.diastolicRange)) {
    return {
      hardStop: true,
      reason:
        answers.diastolicRange === "unknown"
          ? "Please measure your blood pressure and return with the reading. A recent diastolic reading is required."
          : "Your diastolic blood pressure is outside the range for online erectile dysfunction treatment.",
    }
  }
  if (selectedExceptNone(answers.cardiacHistory)) {
    return {
      hardStop: true,
      reason: "One of the heart, blood, eye, or pulmonary conditions you selected means this intake cannot continue online.",
    }
  }
  if (selectedExceptNone(answers.penileFindings)) {
    return {
      hardStop: true,
      reason: "One of the penile symptoms you selected means this intake cannot continue online.",
    }
  }
  if (selectedExceptNone(answers.medicalHistory)) {
    return {
      hardStop: true,
      reason: "One of the medical conditions you selected means this intake cannot continue online.",
    }
  }
  if (selectedExceptNone(answers.nitrateMedications)) {
    return {
      hardStop: true,
      reason:
        "Nitrates, nitroglycerin, or nitric-oxide supplements cannot be combined with this treatment. This intake cannot continue online.",
    }
  }
  if (selectedExceptNone(answers.recreationalDrugs)) {
    return {
      hardStop: true,
      reason: "Recent use of one of the listed substances means this intake cannot continue online.",
    }
  }
  if (answers.pde5Allergy === "yes") {
    return {
      hardStop: true,
      reason: "A known allergy to sildenafil, tadalafil, vardenafil, or avanafil means this intake cannot continue online.",
    }
  }
  return { hardStop: false, reason: "" }
}

export function missingEdOlaFields(answers: EdOlaAnswers): string[] {
  const fields: string[] = []
  if (!answers.sexAtBirth) fields.push("sexAtBirth")
  if (!answers.heightFeet || !answers.heightInches) fields.push("height")
  if (!answers.weightLbs) fields.push("weightLbs")
  if (!answers.answersComplete) fields.push("answersComplete")
  if (!answers.erectionDifficulty) fields.push("erectionDifficulty")
  if (!answers.morningErections) fields.push("morningErections")
  if (answers.priorTreatments.length === 0) fields.push("priorTreatments")
  if (selectedExceptNone(answers.priorTreatments) && !answers.priorEffectiveness) fields.push("priorEffectiveness")
  if (!answers.physicalExam3Years) fields.push("physicalExam3Years")
  if (!answers.systolicRange) fields.push("systolicRange")
  if (!answers.diastolicRange) fields.push("diastolicRange")
  if (answers.cardiacHistory.length === 0) fields.push("cardiacHistory")
  if (answers.penileFindings.length === 0) fields.push("penileFindings")
  if (answers.medicalHistory.length === 0) fields.push("medicalHistory")
  if (answers.nitrateMedications.length === 0) fields.push("nitrateMedications")
  if (answers.recreationalDrugs.length === 0) fields.push("recreationalDrugs")
  if (!answers.pde5Allergy) fields.push("pde5Allergy")
  if (!answers.otherAllergies.trim()) fields.push("otherAllergies")
  if (!answers.currentMedications.trim()) fields.push("currentMedications")
  if (!answers.preferredMedication) fields.push("preferredMedication")
  if (!answers.medicalConditions.trim()) fields.push("medicalConditions")
  return fields
}

export function formatEdOlaSummary(answers: EdOlaAnswers): string {
  return [
    `Sex assigned at birth: ${answers.sexAtBirth || "Not answered"}`,
    `Height: ${answers.heightFeet || "?"} ft ${answers.heightInches || "?"} in`,
    `Weight: ${answers.weightLbs || "?"} lb`,
    `Agrees answers are complete: ${answers.answersComplete || "Not answered"}`,
    `Difficulty with erections: ${labelFor(ED_OLA_OPTIONS.erectionDifficulty, answers.erectionDifficulty)}`,
    `Night-time and morning erections: ${labelFor(ED_OLA_OPTIONS.morningErections, answers.morningErections)}`,
    `Treatments tried: ${labelsFor(ED_OLA_OPTIONS.priorTreatments, answers.priorTreatments)}`,
    `Prior treatment effect: ${answers.priorEffectiveness ? labelFor(ED_OLA_OPTIONS.priorEffectiveness, answers.priorEffectiveness) : "Not applicable"}`,
    `Physical exam in past 3 years: ${answers.physicalExam3Years || "Not answered"}`,
    `Systolic range: ${labelFor(ED_OLA_OPTIONS.systolic, answers.systolicRange)}`,
    `Diastolic range: ${labelFor(ED_OLA_OPTIONS.diastolic, answers.diastolicRange)}`,
    `Cardiac and listed conditions: ${labelsFor(ED_OLA_OPTIONS.cardiacHistory, answers.cardiacHistory)}`,
    `Penile findings: ${labelsFor(ED_OLA_OPTIONS.penileFindings, answers.penileFindings)}`,
    `Other medical history: ${labelsFor(ED_OLA_OPTIONS.medicalHistory, answers.medicalHistory)}`,
    `Nitrate or nitric-oxide products: ${labelsFor(ED_OLA_OPTIONS.nitrateMedications, answers.nitrateMedications)}`,
    `Recreational drugs in past 6 months: ${labelsFor(ED_OLA_OPTIONS.recreationalDrugs, answers.recreationalDrugs)}`,
    `Allergy to sildenafil, tadalafil, vardenafil, or avanafil: ${answers.pde5Allergy || "Not answered"}`,
    `Other allergies: ${answers.otherAllergies || "Not answered"}`,
    `Current medications: ${answers.currentMedications || "Not answered"}`,
    `Preferred medication: ${labelFor(ED_OLA_OPTIONS.preferredMedication, answers.preferredMedication)}`,
    `Medical conditions: ${answers.medicalConditions || "Not answered"}`,
    `Additional information: ${answers.additionalInfo || "None"}`,
  ].join("\n")
}

export function edOlaQuestionPairs(answers: EdOlaAnswers): { question: string; answer: string }[] {
  return formatEdOlaSummary(answers)
    .split("\n")
    .map((line) => {
      const splitAt = line.indexOf(": ")
      if (splitAt < 0) return { question: line, answer: "Not answered" }
      return { question: line.slice(0, splitAt), answer: line.slice(splitAt + 2) }
    })
}
