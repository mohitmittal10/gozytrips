import React from 'react';

export type PdfFieldLabels = Record<string, string>;

export interface FieldLabelDefinition {
    key: string;
    label: string;
    defaultPlaceholder: string;
    group: 'cover' | 'overview' | 'logistics' | 'policies' | 'pricing';
}

export const FIELD_LABEL_GROUPS: { id: FieldLabelDefinition['group']; title: string }[] = [
    { id: 'cover', title: 'Cover & Client Details' },
    { id: 'overview', title: 'Destination & Itinerary' },
    { id: 'logistics', title: 'Accommodations & Transit' },
    { id: 'policies', title: 'Inclusions & Policies' },
    { id: 'pricing', title: 'Pricing & Bank Details' },
];

export const FIELD_LABEL_DEFINITIONS: FieldLabelDefinition[] = [
    // Cover & Client Details
    { key: 'preparedFor', label: 'Prepared For Label', defaultPlaceholder: 'Prepared For', group: 'cover' },
    { key: 'preparedBy', label: 'Prepared By Label', defaultPlaceholder: 'Prepared By', group: 'cover' },
    { key: 'clientDetails', label: 'Client Details Heading', defaultPlaceholder: 'Client Details', group: 'cover' },
    { key: 'clientNameLabel', label: 'Client Name Label', defaultPlaceholder: 'Client Name', group: 'cover' },
    { key: 'agencyDetails', label: 'Agency Details Heading', defaultPlaceholder: 'Agency Details', group: 'cover' },
    { key: 'durationLabel', label: 'Duration Label', defaultPlaceholder: 'Duration', group: 'cover' },
    { key: 'travelersLabel', label: 'Travelers Label', defaultPlaceholder: 'Travelers', group: 'cover' },
    { key: 'adultsLabel', label: 'Adults Label', defaultPlaceholder: 'Adults', group: 'cover' },
    { key: 'childrenLabel', label: 'Children Label', defaultPlaceholder: 'Children', group: 'cover' },
    { key: 'infantsLabel', label: 'Infants Label', defaultPlaceholder: 'Infants', group: 'cover' },
    { key: 'totalBudgetLabel', label: 'Total Budget Label', defaultPlaceholder: 'Total Budget', group: 'cover' },
    { key: 'departureLabel', label: 'Departure Label', defaultPlaceholder: 'Departure', group: 'cover' },
    { key: 'returnLabel', label: 'Return Label', defaultPlaceholder: 'Return', group: 'cover' },
    { key: 'eventsLabel', label: 'Events / Activities Label', defaultPlaceholder: 'Events', group: 'cover' },
    { key: 'bookingRefLabel', label: 'Reference No. Label', defaultPlaceholder: 'Reference', group: 'cover' },
    { key: 'issueDateLabel', label: 'Issue Date Label', defaultPlaceholder: 'Issue Date', group: 'cover' },

    // Destination & Itinerary
    { key: 'aboutEyebrow', label: 'About Section Eyebrow', defaultPlaceholder: 'About The Destination', group: 'overview' },
    { key: 'aboutHeading', label: 'About Section Heading', defaultPlaceholder: 'About the place', group: 'overview' },
    { key: 'highlightsHeading', label: 'Highlights Heading', defaultPlaceholder: 'Highlights', group: 'overview' },
    { key: 'glanceEyebrow', label: 'Glance Section Eyebrow', defaultPlaceholder: 'Journey Overview', group: 'overview' },
    { key: 'glanceHeading', label: 'Glance Section Heading', defaultPlaceholder: 'Itinerary at a Glance', group: 'overview' },
    { key: 'glanceDayCol', label: 'Glance Day Column', defaultPlaceholder: 'Day', group: 'overview' },
    { key: 'glanceDestinationCol', label: 'Glance Destination Column', defaultPlaceholder: 'Destination', group: 'overview' },
    { key: 'glanceFocusCol', label: 'Glance Focus Column', defaultPlaceholder: 'Key Focus', group: 'overview' },
    { key: 'itineraryEyebrow', label: 'Itinerary Eyebrow', defaultPlaceholder: 'The Programme', group: 'overview' },
    { key: 'itineraryHeading', label: 'Itinerary Heading', defaultPlaceholder: 'The Itinerary', group: 'overview' },
    { key: 'stayLabel', label: 'Day Stay Label', defaultPlaceholder: 'Stay', group: 'overview' },
    { key: 'mealsLabel', label: 'Day Meals Label', defaultPlaceholder: 'Meals', group: 'overview' },
    { key: 'dayCostLabel', label: 'Day Cost Label', defaultPlaceholder: 'Day Cost', group: 'overview' },

    // Accommodations & Transit
    { key: 'logisticsEyebrow', label: 'Logistics Eyebrow', defaultPlaceholder: 'Accommodations & Flights', group: 'logistics' },
    { key: 'logisticsHeading', label: 'Logistics Section Heading', defaultPlaceholder: 'Travel & Logistics', group: 'logistics' },
    { key: 'accommodationsHeading', label: 'Accommodations Heading', defaultPlaceholder: 'Accommodations', group: 'logistics' },
    { key: 'transitHeading', label: 'Transit Heading', defaultPlaceholder: 'Transit & Logistics', group: 'logistics' },
    { key: 'checkInLabel', label: 'Check-in Label', defaultPlaceholder: 'Check-in', group: 'logistics' },
    { key: 'checkOutLabel', label: 'Check-out Label', defaultPlaceholder: 'Check-out', group: 'logistics' },
    { key: 'hotelRefLabel', label: 'Hotel Booking Ref Label', defaultPlaceholder: 'Booking Ref', group: 'logistics' },
    { key: 'coveredRouteLabel', label: 'Covered Route Label', defaultPlaceholder: 'Covered Route', group: 'logistics' },
    { key: 'modeColLabel', label: 'Manifest Mode Column', defaultPlaceholder: 'Mode & Day', group: 'logistics' },
    { key: 'carrierColLabel', label: 'Manifest Carrier Column', defaultPlaceholder: 'Carrier / Vehicle', group: 'logistics' },
    { key: 'routeColLabel', label: 'Manifest Route Column', defaultPlaceholder: 'Route & Schedule', group: 'logistics' },
    { key: 'referenceColLabel', label: 'Manifest Reference Column', defaultPlaceholder: 'Reference', group: 'logistics' },

    // Inclusions & Policies
    { key: 'inclusionsEyebrow', label: 'Inclusions Eyebrow', defaultPlaceholder: 'Details', group: 'policies' },
    { key: 'inclusionsHeading', label: 'Inclusions Heading', defaultPlaceholder: 'Inclusions', group: 'policies' },
    { key: 'exclusionsHeading', label: 'Exclusions Heading', defaultPlaceholder: 'Exclusions', group: 'policies' },
    { key: 'termsSectionEyebrow', label: 'Terms Eyebrow', defaultPlaceholder: 'Practical', group: 'policies' },
    { key: 'termsSectionHeading', label: 'Terms Section Heading', defaultPlaceholder: 'Terms & Guidelines', group: 'policies' },
    { key: 'paymentMethodsHeading', label: 'Payment Methods Heading', defaultPlaceholder: 'Payment Methods', group: 'policies' },
    { key: 'cancellationHeading', label: 'Cancellation Policy Heading', defaultPlaceholder: 'Cancellation Policy', group: 'policies' },
    { key: 'termsHeading', label: 'Terms & Conditions Heading', defaultPlaceholder: 'Terms & Conditions', group: 'policies' },

    // Pricing & Bank Details
    { key: 'pricingEyebrow', label: 'Pricing Eyebrow', defaultPlaceholder: 'Financial', group: 'pricing' },
    { key: 'pricingHeading', label: 'Pricing Section Heading', defaultPlaceholder: 'Package Invoice', group: 'pricing' },
    { key: 'pricingSubtitle', label: 'Pricing Subtitle', defaultPlaceholder: 'Complete cost breakdown & payment schedule', group: 'pricing' },
    { key: 'descriptionColLabel', label: 'Invoice Description Column', defaultPlaceholder: 'Description', group: 'pricing' },
    { key: 'qtyColLabel', label: 'Invoice Qty Column', defaultPlaceholder: 'Qty', group: 'pricing' },
    { key: 'rateColLabel', label: 'Invoice Rate Column', defaultPlaceholder: 'Rate', group: 'pricing' },
    { key: 'amountColLabel', label: 'Invoice Amount Column', defaultPlaceholder: 'Amount', group: 'pricing' },
    { key: 'subtotalLabel', label: 'Subtotal Label', defaultPlaceholder: 'Subtotal', group: 'pricing' },
    { key: 'taxesLabel', label: 'Taxes & Fees Label', defaultPlaceholder: 'Taxes & Fees', group: 'pricing' },
    { key: 'grandTotalLabel', label: 'Grand Total Label', defaultPlaceholder: 'Grand Total', group: 'pricing' },
    { key: 'paymentScheduleHeading', label: 'Payment Schedule Heading', defaultPlaceholder: 'Payment Schedule', group: 'pricing' },
    { key: 'installmentColLabel', label: 'Installment Column', defaultPlaceholder: 'Installment', group: 'pricing' },
    { key: 'dueDateColLabel', label: 'Due Date Column', defaultPlaceholder: 'Due Date', group: 'pricing' },
    { key: 'percentageColLabel', label: 'Percentage Column', defaultPlaceholder: 'Percentage', group: 'pricing' },
    { key: 'bankSectionHeading', label: 'Bank Section Heading', defaultPlaceholder: 'Agency Account Details', group: 'pricing' },
    { key: 'bankCardHeading', label: 'Bank Card Title', defaultPlaceholder: 'Bank Details', group: 'pricing' },
    { key: 'taxCardHeading', label: 'Tax Card Title', defaultPlaceholder: 'Tax & GSTIN', group: 'pricing' },
    { key: 'upiCardHeading', label: 'UPI Card Title', defaultPlaceholder: 'Instant UPI', group: 'pricing' },
    { key: 'accountNameLabel', label: 'Account Name Label', defaultPlaceholder: 'Account Name', group: 'pricing' },
    { key: 'bankNameLabel', label: 'Bank Name Label', defaultPlaceholder: 'Bank Name', group: 'pricing' },
    { key: 'accountNumberLabel', label: 'Account Number Label', defaultPlaceholder: 'Account No.', group: 'pricing' },
    { key: 'ifscLabel', label: 'IFSC Code Label', defaultPlaceholder: 'IFSC Code', group: 'pricing' },
    { key: 'upiLabel', label: 'UPI ID Label', defaultPlaceholder: 'UPI ID', group: 'pricing' },
    { key: 'ibanLabel', label: 'IBAN Label', defaultPlaceholder: 'IBAN', group: 'pricing' },
    { key: 'swiftLabel', label: 'SWIFT / BIC Label', defaultPlaceholder: 'SWIFT / BIC', group: 'pricing' },
    { key: 'sortCodeLabel', label: 'Sort Code Label', defaultPlaceholder: 'Sort Code', group: 'pricing' },
    { key: 'branchLabel', label: 'Branch Label', defaultPlaceholder: 'Branch', group: 'pricing' },
    { key: 'gstinLabel', label: 'GSTIN Label', defaultPlaceholder: 'GSTIN', group: 'pricing' },
    { key: 'panLabel', label: 'PAN Label', defaultPlaceholder: 'PAN', group: 'pricing' },
];

export function getFieldLabel(itinerary: any, key: string, fallback: string): string {
    const custom = itinerary?.fieldLabels?.[key];
    if (typeof custom === 'string' && custom.trim().length > 0) {
        return custom.trim();
    }
    return fallback;
}

export function fieldLabelAttrs(key: string, fallback: string) {
    return {
        'data-field': `fieldLabels.${key}`,
        'data-default-label': fallback,
    };
}

export function FieldLabel({
    itinerary,
    labelKey,
    fallback,
    style,
    className,
}: {
    itinerary: any;
    labelKey: string;
    fallback: string;
    style?: React.CSSProperties;
    className?: string;
}) {
    return (
        <span
            data-field={`fieldLabels.${labelKey}`}
            data-default-label={fallback}
            style={style}
            className={className}
        >
            {getFieldLabel(itinerary, labelKey, fallback)}
        </span>
    );
}
