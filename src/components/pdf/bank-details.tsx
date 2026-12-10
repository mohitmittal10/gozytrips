import React from 'react';
import { StitchIcon } from './logistics-helpers';
import { fieldLabelAttrs, getFieldLabel } from './field-labels';

export interface ParsedAgencyBankDetails {
    bankName: string;
    accountName: string;
    accountNumber: string;
    ifscCode: string;
    upiId: string;
    iban: string;
    swiftCode: string;
    sortCode: string;
    branch: string;
    gstin: string;
    pan: string;
    extraRows: { k: string; v: string }[];
    hasBankFields: boolean;
    hasTaxFields: boolean;
    hasUpi: boolean;
    hasBankData: boolean;
}

export interface BankDetailRow {
    label: string;
    labelKey?: string;
    value: string;
    mono?: boolean;
    emphasize?: boolean;
}

const formatAccountNumber = (raw: string): string => {
    const cleaned = raw.trim();
    if (!cleaned) return '';
    const digitsOnly = cleaned.replace(/[\s-]/g, '');
    if (/^\d{8,18}$/.test(digitsOnly)) {
        return digitsOnly.replace(/(\d{4})(?=\d)/g, '$1 ');
    }
    return cleaned;
};

const formatIfscCode = (raw: string): string => {
    const cleaned = raw.replace(/\s+/g, '').toUpperCase();
    return cleaned;
};

/**
 * Extracts and normalizes all bank, tax (GSTIN/PAN), and UPI payment fields
 * from itinerary overrides, agent info, and Supabase `agency_settings` (supporting
 * both freeform `bank_details` text and structured camelCase/snake_case columns).
 */
export function resolveAgencyBankDetails(params: {
    data?: any;
    agencySettings?: any;
    agent?: any;
    itinerary?: any;
    companyName?: string;
    upiFallback?: string;
}): ParsedAgencyBankDetails {
    const { data, agencySettings, agent, itinerary, companyName, upiFallback } = params;

    const overrides = itinerary?.agencyOverrides || itinerary?.agency || {};
    const effectiveCompanyName = String(
        companyName ||
        overrides?.companyName ||
        overrides?.company_name ||
        agent?.companyName ||
        agencySettings?.brand_name ||
        agencySettings?.company_name ||
        ''
    ).trim();

    let bankName = '';
    let accountName = '';
    let accountNumber = '';
    let ifscCode = '';
    let upiId = String(
        upiFallback ||
        itinerary?.upi ||
        overrides?.upi ||
        agent?.upi ||
        agencySettings?.upi ||
        agencySettings?.upi_id ||
        agencySettings?.upiId ||
        ''
    ).trim();
    let iban = '';
    let swiftCode = '';
    let sortCode = '';
    let branch = '';
    let gstin = String(
        itinerary?.gstNumber ||
        itinerary?.gstin ||
        overrides?.gstNumber ||
        overrides?.gstin ||
        agencySettings?.gst_number ||
        agencySettings?.gstNumber ||
        agencySettings?.gstin ||
        agencySettings?.tax_id ||
        agencySettings?.taxId ||
        ''
    ).trim().toUpperCase();
    let pan = String(
        itinerary?.pan ||
        overrides?.pan ||
        agencySettings?.pan ||
        agencySettings?.pan_number ||
        agencySettings?.panNumber ||
        ''
    ).trim().toUpperCase();
    const extraRows: { k: string; v: string }[] = [];

    const sourceData =
        data ??
        itinerary?.bankDetails ??
        overrides?.bankDetails ??
        agent?.bankDetails ??
        agencySettings?.bank_details ??
        agencySettings?.bankDetails ??
        null;

    const obj =
        typeof sourceData === 'object' && sourceData !== null
            ? sourceData
            : typeof agencySettings?.bank_details === 'object' && agencySettings?.bank_details !== null
                ? agencySettings.bank_details
                : null;

    if (obj) {
        bankName = String(obj.bankName || obj.bank_name || obj.bank || '').trim();
        accountName = String(
            obj.accountName || obj.account_name || obj.account || obj.accountHolder || obj.account_holder || obj.holder_name || ''
        ).trim();
        const rawAcc = String(
            obj.accountNumber || obj.account_number || obj.accountNo || obj.accNo || obj.bankAccountNumber || obj.bank_account_number || ''
        ).trim();
        if (rawAcc) accountNumber = formatAccountNumber(rawAcc);
        const rawIfsc = String(
            obj.ifsc || obj.ifscCode || obj.ifsc_code || obj.bankIfscCode || obj.bank_ifsc_code || ''
        ).trim();
        if (rawIfsc) ifscCode = formatIfscCode(rawIfsc);
        const rawUpi = String(obj.upi || obj.upiId || obj.upi_id || obj.vpa || '').trim();
        if (rawUpi && !upiId) upiId = rawUpi;
        if (obj.iban) iban = String(obj.iban).trim().toUpperCase();
        if (obj.swift || obj.swiftCode || obj.swift_code || obj.bic) {
            swiftCode = String(obj.swift || obj.swiftCode || obj.swift_code || obj.bic).trim().toUpperCase();
        }
        if (obj.sortCode || obj.sort_code) {
            sortCode = String(obj.sortCode || obj.sort_code).trim();
        }
        if (obj.branch || obj.bank_branch || obj.bankBranch) {
            branch = String(obj.branch || obj.bank_branch || obj.bankBranch).trim();
        }
        if (!gstin && (obj.gstin || obj.gstNumber || obj.gst_number)) {
            gstin = String(obj.gstin || obj.gstNumber || obj.gst_number).trim().toUpperCase();
        }
        if (!pan && (obj.pan || obj.pan_number || obj.panNumber)) {
            pan = String(obj.pan || obj.pan_number || obj.panNumber).trim().toUpperCase();
        }
    }

    const textSources = [
        typeof sourceData === 'string' ? sourceData : '',
        typeof agent?.bankDetails === 'string' ? agent.bankDetails : '',
        typeof agencySettings?.bank_details === 'string' ? agencySettings.bank_details : '',
        typeof agencySettings?.bankDetails === 'string' ? agencySettings.bankDetails : '',
    ].filter((s, idx, arr) => Boolean(s && s.trim()) && arr.indexOf(s) === idx);

    const textData = textSources[0] || '';

    if (textData) {
        const lines = textData
            .split(/[\n|•;]+/)
            .map((l: string) => l.trim())
            .filter(Boolean);

        lines.forEach((line: string) => {
            const colonIdx = line.indexOf(':');
            if (colonIdx > 0) {
                const rawLabel = line.slice(0, colonIdx).trim();
                const rawK = rawLabel.toLowerCase();
                const rawV = line.slice(colonIdx + 1).trim();
                if (!rawV) return;

                if (/^bank\s*(name)?$/i.test(rawK)) {
                    if (!bankName) bankName = rawV;
                } else if (/branch\s*(name)?/i.test(rawK)) {
                    if (!branch) branch = rawV;
                } else if (/acc(ount)?\s*(name|holder)|beneficiary|a\/c\s*(name|holder)/i.test(rawK)) {
                    if (!accountName) accountName = rawV;
                } else if (/acc(ount)?\s*(no|num|number)?|a\/c\s*(no|num|number)?/i.test(rawK)) {
                    if (!accountNumber) accountNumber = formatAccountNumber(rawV);
                } else if (/ifsc\s*(code)?/i.test(rawK)) {
                    if (!ifscCode) ifscCode = formatIfscCode(rawV);
                } else if (/upi\s*(id)?|vpa/i.test(rawK)) {
                    if (!upiId) upiId = rawV;
                } else if (/iban/i.test(rawK)) {
                    if (!iban) iban = rawV.toUpperCase();
                } else if (/swift|bic/i.test(rawK)) {
                    if (!swiftCode) swiftCode = rawV.toUpperCase();
                } else if (/sort\s*(code)?/i.test(rawK)) {
                    if (!sortCode) sortCode = rawV;
                } else if (/gst|tax/i.test(rawK)) {
                    if (!gstin) gstin = rawV.toUpperCase();
                } else if (/^pan(\s*(no|num|number))?$/i.test(rawK)) {
                    if (!pan) pan = rawV.toUpperCase();
                } else if (/bank/i.test(rawK)) {
                    if (!bankName) bankName = rawV;
                } else {
                    extraRows.push({ k: rawLabel, v: rawV });
                }
            } else if (line) {
                extraRows.push({ k: 'Details', v: line });
            }
        });
    }

    // Fallback to direct structured fields on agencySettings
    if (!bankName) {
        bankName = String(agencySettings?.bank_name || agencySettings?.bankName || '').trim();
    }
    if (!branch) {
        branch = String(agencySettings?.bank_branch || agencySettings?.bankBranch || agencySettings?.branch || '').trim();
    }
    if (!accountName) {
        accountName = String(
            agencySettings?.account_name ||
            agencySettings?.accountName ||
            agencySettings?.accountHolder ||
            agencySettings?.account_holder ||
            ''
        ).trim();
    }
    if (!accountNumber) {
        const raw = String(
            agencySettings?.account_number ||
            agencySettings?.accountNumber ||
            agencySettings?.bankAccountNumber ||
            agencySettings?.bank_account_number ||
            ''
        ).trim();
        if (raw) accountNumber = formatAccountNumber(raw);
    }
    if (!ifscCode) {
        const raw = String(
            agencySettings?.ifsc_code ||
            agencySettings?.ifscCode ||
            agencySettings?.bankIfscCode ||
            agencySettings?.bank_ifsc_code ||
            ''
        ).trim();
        if (raw) ifscCode = formatIfscCode(raw);
    }
    if (!iban) iban = String(agencySettings?.iban || '').trim().toUpperCase();
    if (!swiftCode) {
        swiftCode = String(agencySettings?.swift_code || agencySettings?.swiftCode || '').trim().toUpperCase();
    }
    if (!sortCode) {
        sortCode = String(agencySettings?.sort_code || agencySettings?.sortCode || '').trim();
    }

    const hasBankFields = Boolean(
        bankName ||
        branch ||
        accountName ||
        accountNumber ||
        ifscCode ||
        swiftCode ||
        iban ||
        sortCode ||
        extraRows.length > 0
    );
    const hasTaxFields = Boolean(gstin || pan);
    const hasUpi = Boolean(upiId);
    const hasBankData = hasBankFields || hasTaxFields || hasUpi;

    if (hasBankFields) {
        if (!accountName && effectiveCompanyName) {
            accountName = effectiveCompanyName;
        }
        if (!bankName && accountNumber) {
            bankName = 'Bank Account';
        }
    }

    return {
        bankName,
        accountName,
        accountNumber,
        ifscCode,
        upiId,
        iban,
        swiftCode,
        sortCode,
        branch,
        gstin,
        pan,
        extraRows,
        hasBankFields,
        hasTaxFields,
        hasUpi,
        hasBankData,
    };
}

export function buildBankDetailRows(details: ParsedAgencyBankDetails): BankDetailRow[] {
    return [
        ...(details.bankName ? [{ label: 'Bank Name', labelKey: 'bankNameLabel', value: details.bankName, emphasize: true }] : []),
        ...(details.branch ? [{ label: 'Branch', labelKey: 'branchLabel', value: details.branch }] : []),
        ...(details.accountName ? [{ label: 'Account Name', labelKey: 'accountNameLabel', value: details.accountName }] : []),
        ...(details.accountNumber ? [{ label: 'Account No.', labelKey: 'accountNumberLabel', value: details.accountNumber, mono: true, emphasize: true }] : []),
        ...(details.ifscCode ? [{ label: 'IFSC Code', labelKey: 'ifscLabel', value: details.ifscCode, mono: true }] : []),
        ...(details.swiftCode ? [{ label: 'SWIFT / BIC', labelKey: 'swiftLabel', value: details.swiftCode, mono: true }] : []),
        ...(details.iban ? [{ label: 'IBAN', labelKey: 'ibanLabel', value: details.iban, mono: true }] : []),
        ...(details.sortCode ? [{ label: 'Sort Code', labelKey: 'sortCodeLabel', value: details.sortCode, mono: true }] : []),
        ...details.extraRows.map((r) => ({ label: r.k, value: r.v })),
    ];
}

export interface BankCardsStyleConfig {
    sectionTitle?: string;
    sectionTitleStyle?: React.CSSProperties;
    gridStyle?: React.CSSProperties;
    cardStyle: React.CSSProperties;
    cardHeaderStyle?: React.CSSProperties;
    eyebrowColor: string;
    labelColor: string;
    valueColor: string;
    dividerColor: string;
    monoFont?: string;
    showIcons?: boolean;
    companyName?: string;
    itinerary?: any;
}

/**
 * Renders structured Bank Remittance, Tax & GSTIN, and Instant UPI cards
 * tailored to each PDF theme's palette and typography.
 */
export const PdfBankPaymentCards = ({
    details,
    config,
    itinerary: propItinerary,
}: {
    details: ParsedAgencyBankDetails;
    config: BankCardsStyleConfig;
    itinerary?: any;
}) => {
    if (!details.hasBankData) return null;

    const itinerary = propItinerary ?? config.itinerary;
    const bankRows = buildBankDetailRows(details);
    const monoFont = config.monoFont || 'var(--font-mono), ui-monospace, SFMono-Regular, monospace';

    const renderRows = (rows: BankDetailRow[]) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {rows.map((row, idx) => (
                <div
                    key={idx}
                    style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: '12px',
                        paddingBottom: idx === rows.length - 1 ? 0 : '5px',
                        borderBottom: idx === rows.length - 1 ? 'none' : `1px dashed ${config.dividerColor}`,
                    }}
                >
                    <span
                        {...(row.labelKey ? fieldLabelAttrs(row.labelKey, row.label) : {})}
                        style={{
                            fontSize: '10px',
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            color: config.labelColor,
                            fontWeight: 600,
                            flexShrink: 0,
                        }}
                    >
                        {row.labelKey ? getFieldLabel(itinerary, row.labelKey, row.label) : row.label}
                    </span>
                    <span
                        style={{
                            fontSize: row.mono ? '11px' : '12px',
                            fontFamily: row.mono ? monoFont : 'inherit',
                            fontWeight: row.emphasize ? 700 : 600,
                            color: config.valueColor,
                            textAlign: 'right',
                            wordBreak: 'break-word',
                        }}
                    >
                        {row.value}
                    </span>
                </div>
            ))}
        </div>
    );

    const taxRows: BankDetailRow[] = [
        ...(config.companyName ? [{ label: 'Entity', labelKey: 'entityLabel', value: config.companyName }] : []),
        ...(details.gstin ? [{ label: 'GSTIN', labelKey: 'gstinLabel', value: details.gstin, mono: true, emphasize: true }] : []),
        ...(details.pan ? [{ label: 'PAN', labelKey: 'panLabel', value: details.pan, mono: true }] : []),
    ];

    const upiRows: BankDetailRow[] = [
        ...(config.companyName ? [{ label: 'Merchant', labelKey: 'merchantLabel', value: config.companyName }] : []),
        ...(details.upiId ? [{ label: 'UPI ID', labelKey: 'upiLabel', value: details.upiId, mono: true, emphasize: true }] : []),
    ];

    const headerBaseStyle: React.CSSProperties = {
        display: 'flex',
        alignItems: 'center',
        gap: '7px',
        paddingBottom: '8px',
        marginBottom: '10px',
        borderBottom: `1px solid ${config.dividerColor}`,
        ...config.cardHeaderStyle,
    };

    const eyebrowStyle: React.CSSProperties = {
        fontSize: '10px',
        color: config.eyebrowColor,
        textTransform: 'uppercase',
        letterSpacing: '1.4px',
        fontWeight: 800,
    };

    return (
        <div>
            {config.sectionTitle && (
                <h2
                    {...fieldLabelAttrs('bankSectionHeading', config.sectionTitle)}
                    style={config.sectionTitleStyle}
                >
                    {getFieldLabel(itinerary, 'bankSectionHeading', config.sectionTitle)}
                </h2>
            )}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                    gap: '18px',
                    ...config.gridStyle,
                }}
            >
                {details.hasBankFields && (
                    <div style={{ ...config.cardStyle, textAlign: 'left' }}>
                        <div style={headerBaseStyle}>
                            {config.showIcons && (
                                <StitchIcon name="account_balance" size={15} color={config.eyebrowColor} />
                            )}
                            <span {...fieldLabelAttrs('bankCardHeading', 'Bank Details')} style={eyebrowStyle}>
                                {getFieldLabel(itinerary, 'bankCardHeading', 'Bank Details')}
                            </span>
                        </div>
                        {renderRows(bankRows)}
                    </div>
                )}

                {details.hasTaxFields && (
                    <div style={{ ...config.cardStyle, textAlign: 'left' }}>
                        <div style={headerBaseStyle}>
                            {config.showIcons && (
                                <StitchIcon name="verified_user" size={15} color={config.eyebrowColor} />
                            )}
                            <span {...fieldLabelAttrs('taxCardHeading', 'Tax & GSTIN')} style={eyebrowStyle}>
                                {getFieldLabel(itinerary, 'taxCardHeading', 'Tax & GSTIN')}
                            </span>
                        </div>
                        {renderRows(taxRows)}
                    </div>
                )}

                {details.hasUpi && (
                    <div style={{ ...config.cardStyle, textAlign: 'left' }}>
                        <div style={headerBaseStyle}>
                            {config.showIcons && (
                                <StitchIcon name="qr_code" size={15} color={config.eyebrowColor} />
                            )}
                            <span {...fieldLabelAttrs('upiCardHeading', 'Instant UPI')} style={eyebrowStyle}>
                                {getFieldLabel(itinerary, 'upiCardHeading', 'Instant UPI')}
                            </span>
                        </div>
                        {renderRows(upiRows)}
                    </div>
                )}
            </div>
        </div>
    );
};
