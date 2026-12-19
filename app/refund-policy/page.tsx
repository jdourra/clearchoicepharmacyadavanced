import type { Metadata } from "next"
import { LegalPageShell } from "@/components/legal-page-shell"
import {
  FULFILLMENT_PHARMACY,
  LEGAL_BUSINESS_NAME,
  MICHIGAN_PHARMACY_LICENSE,
  PHARMACY_DBA,
  SITE_URL,
  TELEHEALTH_PROVIDER,
} from "@/lib/site-config"

export const metadata: Metadata = {
  title: "Refund Policy",
  description: "Refund and cancellation policy for Clear Choice Pharmacy and partner-pharmacy medications.",
  alternates: { canonical: `${SITE_URL}/refund-policy` },
}

export default function RefundPolicyPage() {
  return (
    <LegalPageShell title="Refund Policy">
      <p>Last updated: December 2026</p>
      <p>
        {LEGAL_BUSINESS_NAME}, doing business as {PHARMACY_DBA}, 8276 Merriman Rd, Westland, MI 48185. Michigan
        pharmacy license {MICHIGAN_PHARMACY_LICENSE}.
      </p>
      <h2 className="text-xl font-semibold text-foreground pt-4">Semaglutide and tirzepatide</h2>
      <p>
        You pay by card on this website. The card is authorized when you submit and charged only if treatment is
        approved. The intake is sent to {TELEHEALTH_PROVIDER} after the card is authorized. If treatment is not
        approved, the authorization is released and the card is not charged. If treatment is approved, {FULFILLMENT_PHARMACY} routes the
        prescription to a compounding pharmacy licensed to dispense in the patient's state, which dispenses and ships the medication. Clear Choice Pharmacy
        does not compound or dispense compounded medication. Once that pharmacy has started preparing the prescription,
        the medication charge is not refundable. A
        dispensed compounded prescription cannot be returned.
      </p>
      <h2 className="text-xl font-semibold text-foreground pt-4">ED medication and hormone therapy</h2>
      <p>
        ED medication and hormone therapy use the same card hold as weight loss. {TELEHEALTH_PROVIDER} reviews the intake
        after the card is authorized. If treatment is not approved, the authorization is released and the card is not
        charged. If treatment is approved, {FULFILLMENT_PHARMACY} routes the prescription to a compounding pharmacy
        licensed to dispense in the patient's state, which dispenses and ships the medication. Clear Choice Pharmacy does
        not compound or dispense that medication. Once that pharmacy has started preparing an approved prescription, that
        order is not refundable. A dispensed compounded prescription cannot be returned.
      </p>
      <h2 className="text-xl font-semibold text-foreground pt-4">Medications Clear Choice Pharmacy dispenses</h2>
      <p>
        Non-compounded prescriptions filled at our Westland pharmacy are for Michigan patients. Those orders are paid by
        card when you place the order. See the shipping section below for delivery problems.
      </p>
      <h2 className="text-xl font-semibold text-foreground pt-4">Shipping problems</h2>
      <p>
        Contact us within 48 hours of delivery for a shipping error or damaged product. We review those claims one by
        one.
      </p>
      <h2 className="text-xl font-semibold text-foreground pt-4">Contact</h2>
      <p>
        <a href="mailto:info@clearchoicepharmacy.com" className="text-primary hover:underline">
          info@clearchoicepharmacy.com
        </a>{" "}
        ·{" "}
        <a href="tel:+12489876182" className="text-primary hover:underline">
          (248) 987-6182
        </a>
      </p>
    </LegalPageShell>
  )
}
