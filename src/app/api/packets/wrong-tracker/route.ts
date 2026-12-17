import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const WRONG_TRACKER_REPLY_FILTERS = [
  { latestMatrixReply: { contains: "kindly file", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "correct tracker", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "file to correct", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "wrong tracker", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "separate tracker", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "please file under", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "kindly resubmit", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "to that tracker", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "appropriate tracker", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "tagged as an update", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "updating concerns", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "re file the ticket", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "re-file the ticket", mode: "insensitive" as const } },
  { latestMatrixReply: { contains: "refile the ticket", mode: "insensitive" as const } },
];

export async function GET(req: NextRequest) {
  try {
    const packets = await prisma.packet.findMany({
      where: {
        AND: [
          { OR: WRONG_TRACKER_REPLY_FILTERS },
          {
            NOT: {
              OR: [
                { matrixTags: { has: "available_to_download" } },
                { latestMatrixReply: { contains: "available to download", mode: "insensitive" } },
                { latestMatrixReply: { contains: "available for download", mode: "insensitive" } },
                { latestMatrixReply: { contains: "ready to download", mode: "insensitive" } },
                { latestMatrixReply: { contains: "ready for download", mode: "insensitive" } },
              ]
            }
          }
        ]
      },
      include: { matrixTicket: true },
      orderBy: { latestMatrixReplyDate: "desc" }
    });

    const trns = packets.map((p) => p.normalizedPacketCode);
    const filingRequests = trns.length > 0
      ? await prisma.matrixFilingRequest.findMany({
          where: { trn: { in: trns } },
          orderBy: { createdAt: "desc" }
        })
      : [];

    const remarksByTrn = new Map<string, string>();
    for (const r of filingRequests) {
      if (!remarksByTrn.has(r.trn) && r.remarks) {
        remarksByTrn.set(r.trn, r.remarks);
      }
    }

    const enrichedPackets = packets.map((p) => ({
      ...p,
      originalRemarks: remarksByTrn.get(p.normalizedPacketCode) || null
    }));

    return ok({ packets: enrichedPackets });
  } catch (error) {
    return handleApiError(error);
  }
}
