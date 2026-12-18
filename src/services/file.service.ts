import { promises as fsPromises } from "fs";
import fs from 'fs';
import { Op } from "sequelize";
import { db } from "../db";

export interface FileAttributes {
    cofo_number: string;
    title_holder_name: string;
    landuse_id: string;
    purpose_id: string;
    lga_id: string;
    area_sqm: number;
    location?: string | null;

    commencement_date: string | Date;
    expiry_date: string | Date;

    registration_date?: string | Date | null;
    execution_date?: string | Date | null;
    collection_date?: string | Date | null;

    page_number?: number | null;
    volume_number?: number | null;
    serial_number?: number | null;

    certificate_type?: "Certificate" | "Letter of Grant" | "Application" | null;
    collected?: "Yes" | "No" | null;

    created_by: string;
}

const toDate = (value?: string | Date | null): string | null => {
    if (!value) return null;

    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) {
            throw "Invalid date";
        }

        return [
            value.getFullYear(),
            String(value.getMonth() + 1).padStart(2, "0"),
            String(value.getDate()).padStart(2, "0"),
        ].join("-");
    }

    const date = value.substring(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw "Invalid date format. Use YYYY-MM-DD.";
    }

    const parsed = new Date(`${date}T00:00:00.000Z`);

    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
        throw "Invalid date";
    }

    return date;
};

const calculateExpiryDate = (
    commencementDate: string,
    leaseYears: number
): string => {
    const date = new Date(`${commencementDate}T00:00:00.000Z`);

    date.setUTCFullYear(date.getUTCFullYear() + leaseYears);

    return date.toISOString().split("T")[0];
};

interface Extern {
    cofo_number: string;
    title_holder_name: string;
    landuse_id: string
    purpose_id: string
    file_id: string;
    updated_by: string
}

export const fileService = async (params: FileAttributes) => {
    const transaction = await db.sequelize.transaction();

    try {
        const cofoNumber = params.cofo_number.trim().toUpperCase();

        // Check for an existing property
        const existingFile = await db.File.findOne({
            where: {
                cofo_number: {
                    [Op.iLike]: cofoNumber,
                },
            },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (existingFile) {
            throw `Property with COFO number ${cofoNumber} already exists`
        }

        // 1. Create property
        const file = await db.File.create(
            {
                cofo_number: cofoNumber,
                title_holder_name: params.title_holder_name.trim().toUpperCase(),
                location: params.location || null,
                landuse_id: params.landuse_id,
                purpose_id: params.purpose_id,
                lga_id: params.lga_id,
                area_sqm: params.area_sqm,
                created_by: params.created_by,
            },
            { transaction }
        );

        // 2. Create certificate/registration record
        const record = await db.Record.create(
            {
                file_id: file.id,
                registration_date: toDate(params.registration_date),
                execution_date: toDate(params.execution_date),
                collection_date: toDate(params.collection_date),
                page_number: params.page_number ?? null,
                volume_number: params.volume_number ?? null,
                serial_number: params.serial_number ?? null,
                certificate_type: params.certificate_type ?? null,
                collected: params.collected ?? "No",
                created_by: params.created_by,
            },
            { transaction }
        );

        const commencementDate = toDate(params.commencement_date)!;
        const purpose = await db.Purpose.findByPk(params.purpose_id);

        if (!purpose) {
            throw new Error("Property purpose not found");
        }

        const expiryDate = calculateExpiryDate(
            commencementDate,
            purpose.lease_years
        );

        // 3. Create original grant
        const grant = await db.FileGrant.create(
            {
                file_id: file.id,
                grant_type: "ORIGINAL",
                commencement_date: commencementDate,
                  expiry_date: expiryDate
            },
            { transaction }
        );

        // 4. Create initial purpose history
        const purposeHistory = await db.FilePurposeHistory.create(
            {
                file_id: file.id,
                purpose_id: params.purpose_id,
                effective_from: commencementDate,
                effective_to: null,
            },
            { transaction }
        );

        // 5. Create initial area history
        const areaHistory = await db.FileAreaHistory.create(
            {
                file_id: file.id,
                area_sqm: String(params.area_sqm),
                effective_from: commencementDate,
                effective_to: null,
            },
            { transaction }
        );

        // 6. Create initial title-holder history
        const nameHistory = await db.FileNameHistory.create(
            {
                file_id: file.id,
                title_holder_name: params.title_holder_name.trim().toUpperCase(),
                effective_from: commencementDate,
                effective_to: null,
            },
            { transaction }
        );

        await transaction.commit();

        return {
            ...file.toJSON(),
            record: record.toJSON(),
            grant: grant.toJSON(),
            purposeHistory: purposeHistory.toJSON(),
            areaHistory: areaHistory.toJSON(),
            nameHistory: nameHistory.toJSON(),
        };

    } catch (error) {
        await transaction.rollback();
        throw error;
    }
};


export const getFilesServices = async () => {
    const records = await db.File.findAll({
        order: [['cofo_number', 'ASC']],
        include: [
            {
                model: db.Record,
                required: false,
            },
        ],
    });
    // const records = users.map((user) => basicUserDetails(user));
    const result = records.map((file) => {
        const data = file.toJSON();
        return {
            ...data,
            ...(data.record || {}),
            record: undefined,
        };
    });
    return result
}


export const updateFileService = async (params: Extern) => {
    const { cofo_number,
        title_holder_name, landuse_id,
        purpose_id, updated_by, file_id, ...rest } = params
    const t = await db.sequelize.transaction();
    try {
        await db.File.update(
            params,
            { where: { id: file_id }, transaction: t }
        );

        await db.Record.upsert(
            {
                ...params,
                file_id,

            },
            { transaction: t }
        );

        await t.commit();
    } catch (error) {
        await t.rollback();
        throw error;
    }
}

export const deleteFileService = async (id: string) => {
    const file = await getFile(id);
    await file.destroy()
}

export const getFile = async (id: string) => {
    const file = await db.File.findByPk(id);
    if (!file) throw 'File not found';
    return file;
}