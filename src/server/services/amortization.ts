import Decimal from "decimal.js";
import { addMonthsClipped } from "@/lib/dates";

Decimal.set({ precision: 32, rounding: Decimal.ROUND_HALF_UP });

export type AmortizationPlan = "french" | "italian";

export interface AmortizationInput {
  principalMinor: number;
  taegBp: number;
  termMonths: number;
  firstDueDate: string;
  plan: AmortizationPlan;
}

export interface InstallmentRow {
  index: number;
  dueDate: string;
  principalMinor: number;
  interestMinor: number;
  totalMinor: number;
}

/** Converts an effective annual TAEG into the equivalent monthly rate. */
export function monthlyRateFromTaeg(taegBp: number): Decimal {
  const annual = new Decimal(taegBp).div(10_000);
  if (annual.isZero()) return new Decimal(0);
  return annual.plus(1).pow(new Decimal(1).div(12)).minus(1);
}

export function buildSchedule(input: AmortizationInput): InstallmentRow[] {
  const { principalMinor, termMonths, firstDueDate, plan } = input;
  if (principalMinor <= 0) throw new Error("INVALID_PRINCIPAL");
  if (termMonths < 1 || termMonths > 600) throw new Error("INVALID_TERM");

  const rate = monthlyRateFromTaeg(input.taegBp);
  const rows: InstallmentRow[] = [];

  if (plan === "french") {
    const payment = rate.isZero()
      ? new Decimal(principalMinor).div(termMonths)
      : new Decimal(principalMinor)
          .mul(rate)
          .div(new Decimal(1).minus(rate.plus(1).pow(-termMonths)));

    let remaining = new Decimal(principalMinor);
    for (let index = 1; index <= termMonths; index += 1) {
      const interest = remaining.mul(rate).toDecimalPlaces(0).toNumber();
      let principalPart: number;
      if (index === termMonths) {
        principalPart = remaining.toNumber();
      } else {
        principalPart = Decimal.min(
          payment.minus(interest).toDecimalPlaces(0),
          remaining
        ).toNumber();
      }
      remaining = remaining.minus(principalPart);
      rows.push({
        index,
        dueDate: addMonthsClipped(firstDueDate, index - 1),
        principalMinor: principalPart,
        interestMinor: interest,
        totalMinor: principalPart + interest,
      });
    }
    return rows;
  }

  // Italian: constant principal, decreasing interest on the outstanding balance.
  const basePrincipal = Math.floor(principalMinor / termMonths);
  let remaining = new Decimal(principalMinor);
  for (let index = 1; index <= termMonths; index += 1) {
    const interest = remaining.mul(rate).toDecimalPlaces(0).toNumber();
    const principalPart =
      index === termMonths ? remaining.toNumber() : basePrincipal;
    remaining = remaining.minus(principalPart);
    rows.push({
      index,
      dueDate: addMonthsClipped(firstDueDate, index - 1),
      principalMinor: principalPart,
      interestMinor: interest,
      totalMinor: principalPart + interest,
    });
  }
  return rows;
}

export function summarizeSchedule(rows: InstallmentRow[]) {
  const principalMinor = rows.reduce((sum, row) => sum + row.principalMinor, 0);
  const interestMinor = rows.reduce((sum, row) => sum + row.interestMinor, 0);
  return { principalMinor, interestMinor, totalMinor: principalMinor + interestMinor };
}
