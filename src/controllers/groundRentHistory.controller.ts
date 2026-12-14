
import { Request, Response, NextFunction } from "express";
import { getGroundRentHistory as getGroundRentHistoryService } from "../services/groundRentHistory.service";



export const getGroundRentHistory = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const result = await getGroundRentHistoryService({
      fileId: req.params.fileId as string,
    });

    res.json({
      meta: {
        status: 200,
        message: "Ground-rent history retrieved successfully",
      },
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
