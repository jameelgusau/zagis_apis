
import { Request, Response, NextFunction } from "express";
import Joi from "joi";
import { recordGroundRentPayment } from "../services/groundRentPayment.service";

export const RecordGroundRentPaymentSchema = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    const schema = Joi.object({
        fileId: Joi.string().uuid().required(),

        paymentReference: Joi.string()
            .trim()
            .max(100)
            .required(),

        paymentDate: Joi.string()
            .pattern(/^\d{4}-\d{2}-\d{2}$/)
            .required(),

        amount: Joi.string()
            .pattern(/^\d+(\.\d{1,2})?$/)
            .required(),
    });

    const { error } = schema.validate(req.body);

    if (error) {
        return res.status(400).json({
            message: error.details[0].message,
        });
    }

    next();
};

export const recordGroundRentPaymentController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const {
            fileId,
            paymentReference,
            paymentDate,
            amount,
        } = req.body;

        const result = await recordGroundRentPayment({
            fileId,
            paymentReference,
            paymentDate,
            amount,
        });

        return res.status(201).json({
            message: "Ground-rent payment recorded successfully.",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};
