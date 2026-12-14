import { Request, Response, NextFunction } from "express";
import Joi from "joi";
import validateRequest from "../middlewares/validate-request";
import {
  getGroundRentAssessmentHistory as getGroundRentAssessmentHistoryService,
} from "../services/groundRentAssessmentHistory.service";

export const getGroundRentAssessmentHistorySchema = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const schema = Joi.object({
    fileId: Joi.string().uuid().required(),
  });

  validateRequest(req, next, schema);
};

export const getGroundRentAssessmentHistory = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    console.log("hahahahahahhahahahahhahahahhahahhhhahahahahhahahhahhahhhahhahhahahhahahha")
    const result = await getGroundRentAssessmentHistoryService({
      fileId: req.params.fileId as string,
    });

    res.json({
      meta: {
        status: 200,
        message: "Ground-rent assessment history retrieved successfully.",
      },
      data: result,
    });
  } catch (error) {
    next(error);
  }
};