export interface BeneficiarySource {
  key: string;
  title: string;
  source: "insurance" | "vault";
  detail: string;
}

/** The single review surface: policies with a beneficiary plus estate/care documents in the vault. */
export function beneficiarySources(
  policies: { id: number; name: string; beneficiary?: string | null }[],
  documents: { id: number; name: string; category: string }[],
): BeneficiarySource[] {
  return [
    ...policies
      .filter((policy) => policy.beneficiary?.trim())
      .map((policy) => ({
        key: `insurance-${policy.id}`,
        title: policy.name,
        source: "insurance" as const,
        detail: policy.beneficiary!.trim(),
      })),
    ...documents
      .filter(
        (doc) => doc.category === "estate" || doc.category === "legacy" || doc.category === "care",
      )
      .map((doc) => ({
        key: `vault-${doc.id}`,
        title: doc.name,
        source: "vault" as const,
        detail: doc.category,
      })),
  ];
}
