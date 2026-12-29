import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { MAX_CSV_BYTES, parseAndInferCsv } from "@/lib/csv-import";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import {
  WORKSPACE_COOKIE_NAME,
  WORKSPACE_TTL_DAYS,
  createWorkspaceCsvDataset,
  createWorkspaceToken,
  verifyWorkspaceToken,
} from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(extractClientIp(request.headers), "meta");
  if (!rate.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart form upload." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Please attach a CSV file." },
      { status: 400 },
    );
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "The CSV file is empty." }, { status: 400 });
  }

  if (file.size > MAX_CSV_BYTES) {
    return NextResponse.json(
      { error: "CSV file must be 5 MB or smaller." },
      { status: 413 },
    );
  }

  if (!file.name.toLowerCase().endsWith(".csv") && file.type && !file.type.includes("csv") && file.type !== "text/plain") {
    return NextResponse.json(
      { error: "Only .csv files are supported." },
      { status: 400 },
    );
  }

  let parsed;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sampleLen = Math.min(bytes.length, 4096);
    for (let i = 0; i < sampleLen; i++) {
      if (bytes[i] === 0) {
        return NextResponse.json(
          { error: "This file appears to be binary rather than a plain-text CSV." },
          { status: 400 },
        );
      }
    }
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
    }
    parsed = parseAndInferCsv(text);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not parse the uploaded CSV file.",
      },
      { status: 400 },
    );
  }

  const cookieStore = await cookies();
  const existingSchema = verifyWorkspaceToken(
    cookieStore.get(WORKSPACE_COOKIE_NAME)?.value,
  );
  const newToken = existingSchema ? null : createWorkspaceToken();
  const schemaName = existingSchema ?? newToken!.schemaName;

  try {
    const dataset = await createWorkspaceCsvDataset(schemaName, file.name, parsed);
    const response = NextResponse.json({ dataset }, { status: 201 });
    if (newToken) {
      response.cookies.set(WORKSPACE_COOKIE_NAME, newToken.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: WORKSPACE_TTL_SECONDS,
      });
    }
    return response;
  } catch (error) {
    console.error("CSV upload failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error && error.message.includes("up to")
            ? error.message
            : "Could not import that CSV file into your workspace.",
      },
      { status: 500 },
    );
  }
}

const WORKSPACE_TTL_SECONDS = WORKSPACE_TTL_DAYS * 24 * 60 * 60;
