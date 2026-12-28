export function rentalTerms(l: {
  monthlyRent: number;
  securityDeposit: number | null;
  screeningTerms: string | null;
  holdingTerms: string | null;
}) {
  const money = (x: number) => "$" + x.toLocaleString("en-US");
  return [
    "Advertised monthly rent · " + money(l.monthlyRent),
    "Security deposit · " +
      (l.securityDeposit == null ? "Ask the owner" : money(l.securityDeposit)),
    "Screening · " +
      (l.screeningTerms ||
        "No fee collected on this form. The owner will disclose any screening fees and refund terms separately."),
    "Holding deposit · " +
      (l.holdingTerms ||
        "No payment collected here. This application does not reserve the property."),
  ].join("\n");
}
