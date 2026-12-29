import { NextResponse } from "next/server";
import { apiRoute, requireId } from "@/lib/api";
import { exportCampaign } from "@/lib/campaign-data";
import { attachment, fileNamePart } from "@/lib/text/file-name";

type Params = { id: string };

export const GET = apiRoute<Params>(async (_req, { params }) => {
  const id = requireId((await params).id);
  const bundle = await exportCampaign(id);
  return new NextResponse(JSON.stringify(bundle, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": attachment(
        `sanctum-${fileNamePart(bundle.campaign.name, "campaign")}.json`,
        "sanctum-campaign.json",
      ),
    },
  });
});
