// The optional sections Field Configuration can switch on, as in Tally's
// purchase voucher. Each field's value lives in `voucher.additional[id]`.

export type AdditionalFieldType =
  "text" | "textarea" | "party" | "state" | "country"

export type AdditionalField = {
  id: string
  label: string
  type: AdditionalFieldType
  placeholder?: string
  description?: string
}

export type AdditionalSection = {
  id: string
  title: string
  fields: AdditionalField[]
}

export const additionalSections: AdditionalSection[] = [
  {
    id: "consignee",
    title: "Consignee Details",
    fields: [
      {
        id: "consigneeParty",
        label: "Consignee (Ship To)",
        type: "party",
        placeholder: "Select Consignee (Ship To)",
        description:
          "Defaults to your own registration. Any vendor can be chosen instead.",
      },
      {
        id: "consigneeAddress",
        label: "Address (Consignee)",
        type: "textarea",
        placeholder: "Enter Address",
      },
      {
        id: "consigneeState",
        label: "State (Consignee)",
        type: "state",
        placeholder: "Select State",
      },
      {
        id: "consigneeCountry",
        label: "Country (Consignee)",
        type: "country",
        placeholder: "Select Country",
      },
      {
        id: "consigneePincode",
        label: "Pincode (Consignee)",
        type: "text",
        placeholder: "Enter Pincode",
      },
      {
        id: "consigneeGstin",
        label: "Consignee (GSTIN/UIN)",
        type: "text",
        placeholder: "Enter GSTIN/UIN",
      },
    ],
  },
  {
    id: "import",
    title: "Import Details",
    fields: [
      {
        id: "portCode",
        label: "Port Code",
        type: "text",
        placeholder: "e.g. INMAA1",
      },
      {
        id: "billOfEntryNo",
        label: "Bill of Entry No.",
        type: "text",
        placeholder: "Enter Bill of Entry No.",
      },
    ],
  },
  {
    id: "receipt",
    title: "Receipt Details",
    fields: [
      {
        id: "receiptNoteNo",
        label: "Receipt Note No.",
        type: "text",
        placeholder: "Enter Receipt Note No.",
      },
      {
        id: "dispatchedThrough",
        label: "Dispatched Through",
        type: "text",
        placeholder: "Enter Carrier",
      },
      {
        id: "vehicleNo",
        label: "Motor Vehicle No.",
        type: "text",
        placeholder: "e.g. KA17AB1234",
      },
    ],
  },
  {
    id: "order",
    title: "Order Details",
    fields: [
      {
        id: "orderNo",
        label: "Order No.",
        type: "text",
        placeholder: "Enter Order No.",
      },
      {
        id: "paymentTerms",
        label: "Mode/Terms of Payment",
        type: "text",
        placeholder: "e.g. 30 days",
      },
      {
        id: "deliveryTerms",
        label: "Terms of Delivery",
        type: "text",
        placeholder: "e.g. Ex-works",
      },
    ],
  },
  {
    id: "eway",
    title: "E-Way Bill Details",
    fields: [
      {
        id: "ewayBillNo",
        label: "E-Way Bill No.",
        type: "text",
        placeholder: "12 digits",
      },
      {
        id: "transporterId",
        label: "Transporter ID",
        type: "text",
        placeholder: "Enter Transporter ID",
      },
    ],
  },
  {
    id: "einvoice",
    title: "E-Invoice Details",
    fields: [
      { id: "irn", label: "IRN", type: "text", placeholder: "64 characters" },
      {
        id: "ackNo",
        label: "Ack No.",
        type: "text",
        placeholder: "Enter Ack No.",
      },
    ],
  },
]

export type FieldConfiguration = Record<
  string,
  { enabled: boolean; fields: Record<string, boolean> }
>

export const defaultFieldConfiguration: FieldConfiguration = Object.fromEntries(
  additionalSections.map((section) => [
    section.id,
    {
      enabled: section.id === "consignee",
      fields: Object.fromEntries(
        section.fields.map((field) => [field.id, true])
      ),
    },
  ])
)
