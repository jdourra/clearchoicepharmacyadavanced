"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"
import {
  ED_OLA_OPTIONS,
  edOlaHardStop,
  toggleExclusiveChoice,
  type EdOlaAnswers,
} from "@/lib/ed-ola-questionnaire"
import { cn } from "@/lib/utils"

type EdOlaQuestionnaireProps = {
  answers: EdOlaAnswers
  invalid: (field: string) => boolean
  onChange: (next: EdOlaAnswers) => void
  onHardStop: (reason: string) => void
}

function ChoiceGroup({
  name,
  legend,
  value,
  options,
  invalid,
  onChange,
}: {
  name: string
  legend: string
  value: string
  options: readonly (readonly [string, string])[]
  invalid?: boolean
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-2" data-field={name}>
      <Label className={cn(invalid && "text-destructive")}>{legend}</Label>
      <RadioGroup value={value} onValueChange={onChange}>
        {options.map(([option, label]) => (
          <div key={option} className="flex items-start gap-2">
            <RadioGroupItem value={option} id={`${name}-${option}`} />
            <Label htmlFor={`${name}-${option}`} className="font-normal cursor-pointer leading-snug">
              {label}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  )
}

function MultiGroup({
  name,
  legend,
  values,
  options,
  invalid,
  onToggle,
}: {
  name: string
  legend: string
  values: string[]
  options: readonly (readonly [string, string])[]
  invalid?: boolean
  onToggle: (value: string, checked: boolean) => void
}) {
  return (
    <div className="space-y-2" data-field={name}>
      <Label className={cn(invalid && "text-destructive")}>{legend}</Label>
      <div className="space-y-2">
        {options.map(([option, label]) => (
          <div key={option} className="flex items-start gap-2">
            <Checkbox
              id={`${name}-${option}`}
              checked={values.includes(option)}
              onCheckedChange={(checked) => onToggle(option, checked === true)}
            />
            <Label htmlFor={`${name}-${option}`} className="font-normal cursor-pointer leading-snug">
              {label}
            </Label>
          </div>
        ))}
      </div>
    </div>
  )
}

export function EdOlaQuestionnaire({ answers, invalid, onChange, onHardStop }: EdOlaQuestionnaireProps) {
  const update = (patch: Partial<EdOlaAnswers>) => {
    const next = { ...answers, ...patch }
    onChange(next)
    const stop = edOlaHardStop(next)
    if (stop.hardStop) onHardStop(stop.reason)
  }

  const toggle = (key: keyof EdOlaAnswers, value: string, checked: boolean) => {
    const current = answers[key]
    if (!Array.isArray(current)) return
    update({ [key]: toggleExclusiveChoice(current, value, checked) })
  }

  const triedTreatment = answers.priorTreatments.some((item) => item !== "none")

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h3 className="font-semibold">Erectile dysfunction questionnaire</h3>
        <p className="text-sm text-muted-foreground">
          A clinician can only make a decision from the information you provide. Answer every question completely and
          accurately.
        </p>
      </div>

      <ChoiceGroup
        name="sexAtBirth"
        legend="Sex assigned at birth *"
        value={answers.sexAtBirth}
        invalid={invalid("sexAtBirth")}
        options={[
          ["male", "Male"],
          ["female", "Female"],
        ]}
        onChange={(value) => update({ sexAtBirth: value as EdOlaAnswers["sexAtBirth"] })}
      />

      <div className="grid gap-4 sm:grid-cols-3" data-field="height">
        <div className="space-y-2">
          <Label className={cn(invalid("height") && "text-destructive")}>Height (feet) *</Label>
          <Input
            inputMode="numeric"
            value={answers.heightFeet}
            onChange={(event) => update({ heightFeet: event.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label className={cn(invalid("height") && "text-destructive")}>Height (inches) *</Label>
          <Input
            inputMode="numeric"
            value={answers.heightInches}
            onChange={(event) => update({ heightInches: event.target.value })}
          />
        </div>
        <div className="space-y-2" data-field="weightLbs">
          <Label className={cn(invalid("weightLbs") && "text-destructive")}>Weight (lb) *</Label>
          <Input
            inputMode="numeric"
            value={answers.weightLbs}
            onChange={(event) => update({ weightLbs: event.target.value })}
          />
        </div>
      </div>

      <ChoiceGroup
        name="answersComplete"
        legend="Do you agree to answer all questions completely and accurately? *"
        value={answers.answersComplete}
        invalid={invalid("answersComplete")}
        options={[
          ["yes", "Yes"],
          ["no", "No"],
        ]}
        onChange={(value) => update({ answersComplete: value as EdOlaAnswers["answersComplete"] })}
      />

      <ChoiceGroup
        name="erectionDifficulty"
        legend="Do you have a hard time getting and maintaining an erection that is hard enough for penetration? *"
        value={answers.erectionDifficulty}
        invalid={invalid("erectionDifficulty")}
        options={ED_OLA_OPTIONS.erectionDifficulty}
        onChange={(value) => update({ erectionDifficulty: value })}
      />

      <ChoiceGroup
        name="morningErections"
        legend="Do you have night-time and morning erections? *"
        value={answers.morningErections}
        invalid={invalid("morningErections")}
        options={ED_OLA_OPTIONS.morningErections}
        onChange={(value) => update({ morningErections: value })}
      />

      <MultiGroup
        name="priorTreatments"
        legend="Which of the following treatments have you tried? Select all that apply. *"
        values={answers.priorTreatments}
        invalid={invalid("priorTreatments")}
        options={ED_OLA_OPTIONS.priorTreatments}
        onToggle={(value, checked) => toggle("priorTreatments", value, checked)}
      />

      {triedTreatment ? (
        <ChoiceGroup
          name="priorEffectiveness"
          legend="If you tried treatment before, how effective were the results? *"
          value={answers.priorEffectiveness}
          invalid={invalid("priorEffectiveness")}
          options={ED_OLA_OPTIONS.priorEffectiveness}
          onChange={(value) => update({ priorEffectiveness: value })}
        />
      ) : null}

      <ChoiceGroup
        name="physicalExam3Years"
        legend="In the past 3 years, have you had a physical exam with a healthcare provider? *"
        value={answers.physicalExam3Years}
        invalid={invalid("physicalExam3Years")}
        options={[
          ["yes", "Yes"],
          ["no", "No"],
        ]}
        onChange={(value) => update({ physicalExam3Years: value as EdOlaAnswers["physicalExam3Years"] })}
      />

      <ChoiceGroup
        name="systolicRange"
        legend="In the past 3–6 months, what has your systolic blood pressure been (the top number)? *"
        value={answers.systolicRange}
        invalid={invalid("systolicRange")}
        options={ED_OLA_OPTIONS.systolic}
        onChange={(value) => update({ systolicRange: value })}
      />

      <ChoiceGroup
        name="diastolicRange"
        legend="In the past 3–6 months, what has your diastolic blood pressure been (the bottom number)? *"
        value={answers.diastolicRange}
        invalid={invalid("diastolicRange")}
        options={ED_OLA_OPTIONS.diastolic}
        onChange={(value) => update({ diastolicRange: value })}
      />

      <MultiGroup
        name="cardiacHistory"
        legend="Do you currently have, or have you ever had, any of the following? *"
        values={answers.cardiacHistory}
        invalid={invalid("cardiacHistory")}
        options={ED_OLA_OPTIONS.cardiacHistory}
        onToggle={(value, checked) => toggle("cardiacHistory", value, checked)}
      />

      <MultiGroup
        name="penileFindings"
        legend="Do any of the following conditions apply to you? *"
        values={answers.penileFindings}
        invalid={invalid("penileFindings")}
        options={ED_OLA_OPTIONS.penileFindings}
        onToggle={(value, checked) => toggle("penileFindings", value, checked)}
      />

      <MultiGroup
        name="medicalHistory"
        legend="Do you currently have, or have you ever had, any of the following? *"
        values={answers.medicalHistory}
        invalid={invalid("medicalHistory")}
        options={ED_OLA_OPTIONS.medicalHistory}
        onToggle={(value, checked) => toggle("medicalHistory", value, checked)}
      />

      <MultiGroup
        name="nitrateMedications"
        legend="Do you take any of the following medications or supplements, even occasionally? *"
        values={answers.nitrateMedications}
        invalid={invalid("nitrateMedications")}
        options={ED_OLA_OPTIONS.nitrateMedications}
        onToggle={(value, checked) => toggle("nitrateMedications", value, checked)}
      />

      <MultiGroup
        name="recreationalDrugs"
        legend="In the past 6 months, have you used any of these substances? *"
        values={answers.recreationalDrugs}
        invalid={invalid("recreationalDrugs")}
        options={ED_OLA_OPTIONS.recreationalDrugs}
        onToggle={(value, checked) => toggle("recreationalDrugs", value, checked)}
      />

      <ChoiceGroup
        name="pde5Allergy"
        legend="Do you have a known medication allergy to sildenafil/Viagra, tadalafil/Cialis, vardenafil/Levitra, or avanafil/Stendra? *"
        value={answers.pde5Allergy}
        invalid={invalid("pde5Allergy")}
        options={[
          ["no", "No"],
          ["yes", "Yes"],
        ]}
        onChange={(value) => update({ pde5Allergy: value as EdOlaAnswers["pde5Allergy"] })}
      />

      <div className="space-y-2" data-field="otherAllergies">
        <Label className={cn(invalid("otherAllergies") && "text-destructive")}>
          Do you have any other allergies (medications, foods, dyes, or other)? *
        </Label>
        <Textarea
          value={answers.otherAllergies}
          onChange={(event) => update({ otherAllergies: event.target.value })}
          rows={3}
          placeholder="List them, or write None"
        />
      </div>

      <div className="space-y-2" data-field="currentMedications">
        <Label className={cn(invalid("currentMedications") && "text-destructive")}>
          List your current medications, including prescriptions, over-the-counter medicines, and supplements. *
        </Label>
        <Textarea
          value={answers.currentMedications}
          onChange={(event) => update({ currentMedications: event.target.value })}
          rows={3}
          placeholder="List them, or write None"
        />
      </div>

      <ChoiceGroup
        name="preferredMedication"
        legend="If approved, which medication do you prefer? The clinician decides what is prescribed. *"
        value={answers.preferredMedication}
        invalid={invalid("preferredMedication")}
        options={ED_OLA_OPTIONS.preferredMedication}
        onChange={(value) => update({ preferredMedication: value })}
      />

      <div className="space-y-2" data-field="medicalConditions">
        <Label className={cn(invalid("medicalConditions") && "text-destructive")}>
          List all of your medical conditions. *
        </Label>
        <Textarea
          value={answers.medicalConditions}
          onChange={(event) => update({ medicalConditions: event.target.value })}
          rows={3}
          placeholder="List them, or write None"
        />
      </div>

      <div className="space-y-2">
        <Label>Is there anything else you want the clinician to know?</Label>
        <Textarea
          value={answers.additionalInfo}
          onChange={(event) => update({ additionalInfo: event.target.value })}
          rows={3}
        />
      </div>
    </div>
  )
}
