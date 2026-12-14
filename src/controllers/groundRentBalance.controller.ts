
import { Request, Response, NextFunction } from "express";
import Joi from "joi";
import { getGroundRentBalance } from "../services/groundRentBalance.service";

export const GroundRentBalanceSchema = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    const schema = Joi.object({
        billingYear: Joi.number()
            .integer()
            .min(1900)
            .max(new Date().getFullYear())
            .required(),
    });

    const { error } = schema.validate(req.query);

    if (error) {
        return res.status(400).json({
            message: error.details[0].message,
        });
    }

    next();
};

export const getGroundRentBalanceController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const fileId = req.params.fileId as string;
        const billingYear = Number(req.query.billingYear);

        if (!fileId) {
            return res.status(400).json({
                message: "File ID is required.",
            });
        }

        const balance = await getGroundRentBalance({
            fileId,
            billingYear,
        });

        return res.status(200).json({
            message: "Ground-rent balance retrieved successfully.",
            data: balance,
        });
    } catch (error) {
        next(error);
    }
};
