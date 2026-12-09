import type {
    AcademicItem,
    Category,
    ItemCondition,
    ListingType
} from "../types/market";

import { ApiError } from "./authService";
import { withAccessToken } from "./tokenService";

const API_URL = (
    import.meta.env.PUBLIC_API_URL ||
    "http://localhost:8080/api/v1"
).replace(/\/+$/, "");

interface PageResponse<T> {
    content: T[];
    last: boolean;
}

interface ErrorBody {
    detail?: string;
    message?: string;
    error?: string;
    errors?: Record<string, string>;
}

const FIELD_LABELS: Record<string, string> = {
    studentId: "Estudiante",
    categoryId: "Categoría",
    title: "Título",
    description: "Descripción",
    price: "Precio",
    itemCondition: "Estado",
    listingType: "Modalidad",
    images: "Fotos"
};

export interface NewAcademicItemPayload {
    studentId: number;
    categoryId: number;
    title: string;
    description: string;
    price: number;
    itemCondition: ItemCondition;
    listingType: ListingType;
}

async function parseError(response: Response): Promise<ApiError> {
    const body = await response
        .json()
        .catch(() => null) as ErrorBody | null;

    if (
        body?.errors &&
        typeof body.errors === "object" &&
        Object.keys(body.errors).length > 0
    ) {
        const details = Object.entries(body.errors)
            .map(
                ([field, message]) =>
                    `${FIELD_LABELS[field] ?? field}: ${message}`
            )
            .join(" ");

        return new ApiError(details, response.status);
    }

    return new ApiError(
        body?.detail ||
        body?.message ||
        body?.error ||
        `Error HTTP ${response.status}`,
        response.status
    );
}

export async function getSellCategories(): Promise<Category[]> {
    const categories: Category[] = [];

    let page = 0;
    let last = false;

    while (!last) {
        let response: Response;

        try {
            response = await fetch(
                `${API_URL}/categories/?page=${page}&size=100&sort=categoryId,asc`,
                {
                    headers: {
                        Accept: "application/json"
                    }
                }
            );
        } catch {
            throw new Error(
                "No se ha podido conectar con el servidor."
            );
        }

        if (!response.ok) {
            throw await parseError(response);
        }

        const data = await response.json() as PageResponse<Category>;

        categories.push(...data.content);

        last = data.last;
        page++;
    }

    return categories;
}

export function publishAcademicItem(
    payload: NewAcademicItemPayload,
    images: File[]
): Promise<AcademicItem> {
    const formData = new FormData();

    formData.append(
        "item",
        new Blob(
            [JSON.stringify(payload)],
            { type: "application/json" }
        )
    );

    images.forEach((image) => {
        formData.append("images", image, image.name);
    });

    return withAccessToken(async (token) => {
        let response: Response;

        try {
            response = await fetch(
                `${API_URL}/academic-items/`,
                {
                    method: "POST",
                    headers: {
                        Accept: "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: formData
                }
            );
        } catch {
            throw new Error(
                "No se ha podido conectar con el servidor."
            );
        }

        if (!response.ok) {
            throw await parseError(response);
        }

        return await response.json() as AcademicItem;
    });
}
