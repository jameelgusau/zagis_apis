
import { db } from "../db";

interface GetGroundRentAssessmentHistoryInput {
  fileId: string;
}

// Convert monetary values to kobo to avoid floating-point
// arithmetic when calculating payments and outstanding balances.
const toKobo = (amount: string | number): bigint => {
  const value = Number(amount);

  if (!Number.isFinite(value)) {
    throw new Error("Invalid monetary amount.");
  }

  return BigInt(Math.round(value * 100));
};

const fromKobo = (amount: bigint): string =>
  (Number(amount) / 100).toFixed(2);

export const getGroundRentAssessmentHistory = async ({
  fileId,
}: GetGroundRentAssessmentHistoryInput) => {
  const file = await db.File.findByPk(fileId, {
    attributes: ["id", "cofo_number", "title_holder_name"],
  });

  if (!file) {
    throw new Error("Property file not found.");
  }

  const assessments = await db.GroundRentAssessment.findAll({
    where: { file_id: fileId },
    include: [
      {
        model: db.GroundRentAssessmentItem,
        as: "items",
        required: false,
        include: [
          {
            model: db.GroundRentRate,
            as: "rate",
            attributes: ["id", "rate_per_sqm", "effective_from", "effective_to"],
          },
          {
            model: db.GroundRentPaymentAllocation,
            as: "paymentAllocations",
            required: false,
            include: [
              {
                model: db.GroundRentPayment,
                as: "payment",
                attributes: [
                  "id",
                  "payment_reference",
                  "payment_date",
                  "amount",
                  "is_historical",
                  "receipt_date",
                ],
              },
            ],
          },
        ],
      },
    ],
    order: [
      ["calculation_date", "DESC"],
      ["created_at", "DESC"],
    ],
  });

  const assessmentHistory = assessments.flatMap((assessment: any) =>
    (assessment.items ?? []).map((item: any) => {
      const allocations = item.paymentAllocations ?? [];

      const amountPaidKobo = allocations.reduce(
        (total: bigint, allocation: any) =>
          total + toKobo(allocation.amount),
        0n
      );

      const assessedKobo = toKobo(item.amount);

      const outstandingKobo =
        assessedKobo > amountPaidKobo
          ? assessedKobo - amountPaidKobo
          : 0n;

      return {
        assessment_id: assessment.id,
        assessment_item_id: item.id,
        rent_year: item.rent_year,
        payment_due_date: item.payment_due_date,
        period_start: item.period_start,
        period_end: item.period_end,
        area_sqm: item.area_sqm,
        rate_per_sqm: item.rate_per_sqm,
        assessed_amount: item.amount,
        amount_paid: fromKobo(amountPaidKobo),
        outstanding_amount: fromKobo(outstandingKobo),
        payment_status:
          outstandingKobo === 0n
            ? "PAID"
            : amountPaidKobo > 0n
              ? "PARTIALLY_PAID"
              : "UNPAID",
        rate: item.rate,
        payments: allocations.map((allocation: any) => ({
          allocation_id: allocation.id,
          amount: allocation.amount,
          payment: allocation.payment,
        })),
      };
    })
  );

  return {
    property: {
      id: file.id,
      cofo_number: file.cofo_number,
      title_holder_name: file.title_holder_name,
    },
    summary: {
      total_assessment_items: assessmentHistory.length,
      total_assessed: fromKobo(
        assessmentHistory.reduce(
          (total, item) => total + toKobo(item.assessed_amount),
          0n
        )
      ),
      total_paid: fromKobo(
        assessmentHistory.reduce(
          (total, item) => total + toKobo(item.amount_paid),
          0n
        )
      ),
      total_outstanding: fromKobo(
        assessmentHistory.reduce(
          (total, item) => total + toKobo(item.outstanding_amount),
          0n
        )
      ),
    },
    assessments: assessmentHistory.sort(
      (a, b) => b.rent_year - a.rent_year
    ),
  };
};
