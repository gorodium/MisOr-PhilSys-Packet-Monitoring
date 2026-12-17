"use client";

import { useState, useEffect, useRef } from "react";
import { AlertTriangle, Send, RefreshCw, Loader2, X, ExternalLink, FileText, Layers } from "lucide-react";

type WrongTrackerPacket = {
  id: string;
  packetCode: string;
  normalizedPacketCode: string;
  issueCategory: string | null;
  ticketNumber: string | null;
  latestMatrixReply: string | null;
  latestMatrixReplyAuthor: string | null;
  latestMatrixReplyDate: string | null;
  originalRemarks: string | null;
  matrixTicket?: {
    matrixTicketId: string;
    title: string;
  } | null;
};

function getNextWorkday(date: Date) {
  const result = new Date(date);
  result.setDate(result.getDate() + 1);
  if (result.getDay() === 6) result.setDate(result.getDate() + 2);
  else if (result.getDay() === 0) result.setDate(result.getDate() + 1);
  return result;
}

function formatDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();
  return `${year}-${month}-${day}`;
}

const CATEGORIES = [
  "Admin Portal", "Defective", "Device Not Available", "DSWD Hypercare", "DSWD Uplift",
  "Duplicate PhilID and ePhilID", "ePhilID Password request", "FindMyTRN", "Healing",
  "Login Issue", "Lost Registration", "Manual Upload", "MIssing Packet", "Multi Protect",
  "MVS Concerns", "NO PSN", "No QR", "No QR and Photo", "Onboarding", "Packet Issue",
  "Packet Retrieval", "Photo Mismatch", "POB Mismatch", "Regclient Issue", "Remapping",
  "Stolen", "Sync Failure", "Transmittal", "Unable to Upload", "With PSN"
];

export function WrongTrackerClient() {
  const [packets, setPackets] = useState<WrongTrackerPacket[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [selectedPacket, setSelectedPacket] = useState<WrongTrackerPacket | null>(null);
  const [trackerId, setTrackerId] = useState<number | "">("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [statusId, setStatusId] = useState<number>(1);
  const [priorityId, setPriorityId] = useState<number>(2);
  const [assigneeId, setAssigneeId] = useState<number | "">("");
  const [categoryId, setCategoryId] = useState<number | string>("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Options
  const [trackersList, setTrackersList] = useState<{ id: number; name: string }[]>([]);
  const [assigneesList, setAssigneesList] = useState<{ id: number; name: string }[]>([]);

  // Batch Refile All state
  const [showRefileAllModal, setShowRefileAllModal] = useState(false);
  const [batchAssigneeId, setBatchAssigneeId] = useState<number | "">("");
  const [batchCategoryName, setBatchCategoryName] = useState<string>("");
  const [batchRefiling, setBatchRefiling] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0, succeeded: 0, failed: 0 });
  const stopBatchRef = useRef(false);

  async function fetchPackets() {
    setLoading(true);
    try {
      const res = await fetch("/api/packets/wrong-tracker");
      if (res.ok) {
        const data = await res.json();
        setPackets(data.packets || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function fetchOptions() {
    try {
      const res = await fetch("/api/matrix/options");
      if (res.ok) {
        const data = await res.json();
        if (data.assignees) setAssigneesList(data.assignees);
        if (data.trackers) {
          const allowedTrackers = data.trackers.filter((t: any) =>
            t.name === "ePhilID TRN Concerns" || t.name === "Updating Concerns" || t.name === "ePhilID QR Concerns"
          );
          setTrackersList(allowedTrackers);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }

  useEffect(() => {
    fetchPackets();
    fetchOptions();
  }, []);

  function resolvePacketDefaults(packet: WrongTrackerPacket) {
    const replyLower = (packet.latestMatrixReply || "").toLowerCase();
    let defaultTrackerName = "ePhilID TRN Concerns";
    if (replyLower.includes("qr") || replyLower.includes("photo")) {
      defaultTrackerName = "ePhilID QR Concerns";
    } else if (replyLower.includes("updating")) {
      defaultTrackerName = "Updating Concerns";
    }

    const foundTracker =
      trackersList.find(t => t.name.toLowerCase().includes(defaultTrackerName.toLowerCase())) ||
      trackersList.find(t => t.name.toLowerCase().includes("trn concerns"));

    const remarksToUse = packet.originalRemarks || packet.issueCategory || "";
    const lowerRemarks = remarksToUse.toLowerCase();
    const aaron = assigneesList.find(a => a.name.toLowerCase().includes("aaron"));
    const joshua = assigneesList.find(a => a.name.toLowerCase().includes("joshua"));

    let initialAssigneeId: number | "" = "";
    let initialCategory = "";

    if (lowerRemarks.includes("unclickable")) {
      initialCategory = "With PSN";
      if (aaron) initialAssigneeId = aaron.id;
    } else if (lowerRemarks.includes("still in progress")) {
      initialCategory = "NO PSN";
      if (joshua) initialAssigneeId = joshua.id;
    } else if (lowerRemarks.includes("no photo") || lowerRemarks.includes("no qr")) {
      initialCategory = "No QR and Photo";
      if (aaron) initialAssigneeId = aaron.id;
    } else if (replyLower.includes("mvs concerns")) {
      initialCategory = "MVS Concerns";
    }

    const resolvedTrackerId: number | "" = foundTracker ? foundTracker.id : (trackersList[0]?.id ?? "");
    const fallbackAssigneeId: number | "" = lowerRemarks.includes("still in progress")
      ? (joshua?.id ?? aaron?.id ?? "")
      : (aaron?.id ?? joshua?.id ?? "");

    return {
      defaultTrackerName,
      trackerId: resolvedTrackerId,
      subject: `${defaultTrackerName} - Misamis Oriental`,
      description: `TRN: ${packet.normalizedPacketCode}\n\nDescribe the TRN issue/s: ${remarksToUse}`,
      initialAssigneeId,
      initialCategory,
      fallbackAssigneeId,
      fallbackCategory: initialCategory || (lowerRemarks.includes("still in progress") ? "NO PSN" : "With PSN"),
    };
  }

  function openModal(packet: WrongTrackerPacket) {
    setSelectedPacket(packet);
    const defaults = resolvePacketDefaults(packet);

    setTrackerId(defaults.trackerId);
    setSubject(defaults.subject);
    setDescription(defaults.description);
    setStatusId(1);
    setPriorityId(2);
    setAssigneeId(defaults.initialAssigneeId);
    setCategoryId(defaults.initialCategory);

    const today = new Date();
    setStartDate(formatDate(today));
    setDueDate(formatDate(getNextWorkday(today)));
  }

  async function executeRefileAll() {
    if (batchRefiling || packets.length === 0) return;

    const snapshot = [...packets];
    setShowRefileAllModal(false);
    setErrorMessage("");
    setSuccessMessage("");
    stopBatchRef.current = false;
    setBatchRefiling(true);
    setBatchProgress({ current: 0, total: snapshot.length, succeeded: 0, failed: 0 });

    const today = new Date();
    const batchStartDate = formatDate(today);
    const batchDueDate = formatDate(getNextWorkday(today));

    let succeeded = 0;
    let failed = 0;
    const failedTickets: string[] = [];

    for (let i = 0; i < snapshot.length; i++) {
      if (stopBatchRef.current) break;

      const packet = snapshot[i];
      const defaults = resolvePacketDefaults(packet);
      const chosenAssignee = batchAssigneeId || defaults.initialAssigneeId || defaults.fallbackAssigneeId || undefined;
      const chosenCategory = batchCategoryName || defaults.fallbackCategory || undefined;

      try {
        const res = await fetch(`/api/packets/wrong-tracker/file`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            packetId: packet.id,
            trackerId: defaults.trackerId || undefined,
            title: defaults.subject,
            body: defaults.description,
            statusId: 1,
            priorityId: 2,
            assigneeId: chosenAssignee || undefined,
            categoryName: chosenCategory,
            startDate: batchStartDate,
            dueDate: batchDueDate,
          })
        });

        if (res.ok) {
          succeeded++;
          setPackets(prev => prev.filter(p => p.id !== packet.id));
        } else {
          failed++;
          failedTickets.push(packet.normalizedPacketCode);
        }
      } catch {
        failed++;
        failedTickets.push(packet.normalizedPacketCode);
      }

      setBatchProgress({ current: i + 1, total: snapshot.length, succeeded, failed });
      await new Promise(r => setTimeout(r, 400));
    }

    setBatchRefiling(false);
    await fetchPackets();

    if (stopBatchRef.current) {
      setSuccessMessage(`Stopped Refile All early. Refiled ${succeeded} packet(s)${failed > 0 ? `, ${failed} failed` : ""}.`);
    } else if (failed > 0) {
      setErrorMessage(`Refile All complete: ${succeeded} succeeded, ${failed} failed (${failedTickets.slice(0, 5).join(", ")}${failedTickets.length > 5 ? "..." : ""}).`);
    } else {
      setSuccessMessage(`Successfully refiled all ${succeeded} packet(s) to their target trackers.`);
    }
  }

  function handleTrackerChange(id: number) {
    setTrackerId(id);
    const tracker = trackersList.find(t => t.id === id);
    if (tracker) {
      setSubject(`${tracker.name} - Misamis Oriental`);
    }
  }

  function handleCategoryChange(cat: string) {
    setCategoryId(cat);
    if (cat === "NO PSN") {
      const joshua = assigneesList.find(a => a.name.toLowerCase().includes("joshua"));
      if (joshua) setAssigneeId(joshua.id);
    } else if (cat === "With PSN") {
      const aaron = assigneesList.find(a => a.name.toLowerCase().includes("aaron"));
      if (aaron) setAssigneeId(aaron.id);
    }
  }

  async function handleFileToMatrix(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPacket) return;

    // This uses a new API endpoint that files directly for a packet (not MatrixFilingRequest)
    setSubmitting(true);
    try {
      const res = await fetch(`/api/packets/wrong-tracker/file`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packetId: selectedPacket.id,
          trackerId: trackerId || undefined,
          title: subject,
          body: description,
          statusId: statusId || undefined,
          priorityId: priorityId || undefined,
          assigneeId: assigneeId || undefined,
          categoryName: categoryId || undefined,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
        })
      });

      if (res.ok) {
        const data = await res.json();
        setSuccessMessage(`Ticket filed successfully! Ticket #${data.ticketNumber}`);
        setSelectedPacket(null);
        fetchPackets();
      } else {
        const errData = await res.json();
        setErrorMessage(errData.error || "Failed to file ticket to Matrix");
      }
    } catch (e) {
      setErrorMessage("Submission failed. Check network connection.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ padding: "32px", maxWidth: "1300px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 700, margin: "0 0 8px 0", color: "var(--text)", display: "flex", alignItems: "center", gap: "10px" }}>
            <AlertTriangle size={24} color="#f59e0b" />
            Wrong Tracker — Refile Queue
          </h1>
          <p style={{ color: "var(--muted)", margin: 0, fontSize: "14px" }}>
            Packets where Matrix replied to refile or resubmit to another tracker (e.g. Updating Concerns, correct tracker). Select a packet to refile it.
          </p>
        </div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <button
            onClick={() => setShowRefileAllModal(true)}
            disabled={loading || batchRefiling || packets.length === 0}
            className="btn btn-primary"
            style={{ display: "flex", alignItems: "center", gap: "6px" }}
          >
            {batchRefiling ? <Loader2 size={15} className="spin" /> : <Layers size={15} />}
            {batchRefiling ? `Refiling ${batchProgress.current}/${batchProgress.total}...` : `Refile All (${packets.length})`}
          </button>
          <button onClick={fetchPackets} disabled={loading || batchRefiling} className="btn btn-outline" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {loading ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
            Refresh
          </button>
        </div>
      </div>

      {/* Batch Refiling Progress Banner */}
      {batchRefiling && (
        <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1e3a8a", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1 }}>
            <Loader2 size={16} className="spin" />
            <span>
              Refiling packets to Matrix: <strong>{batchProgress.current}</strong> of <strong>{batchProgress.total}</strong>
              {" "}({batchProgress.succeeded} succeeded{batchProgress.failed > 0 ? `, ${batchProgress.failed} failed` : ""})
            </span>
          </div>
          <button
            onClick={() => { stopBatchRef.current = true; }}
            className="btn btn-outline"
            style={{ padding: "4px 12px", fontSize: "12px" }}
          >
            Stop
          </button>
        </div>
      )}

      {/* Success / Error messages */}
      {successMessage && (
        <div style={{ background: "#d1fae5", border: "1px solid #6ee7b7", color: "#065f46", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage("")} style={{ background: "none", border: "none", cursor: "pointer", color: "#065f46" }}><X size={16} /></button>
        </div>
      )}
      {errorMessage && (
        <div style={{ background: "#fee2e2", border: "1px solid #fca5a5", color: "#991b1b", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage("")} style={{ background: "none", border: "none", cursor: "pointer", color: "#991b1b" }}><X size={16} /></button>
        </div>
      )}

      {/* Packet List */}
      <div style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)", borderRadius: "12px", overflow: "hidden", boxShadow: "var(--shadow)" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)", backgroundColor: "rgba(245,158,11,0.05)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "var(--text)" }}>
            Packets Needing Refiling
            {!loading && <span style={{ marginLeft: "8px", background: "#f59e0b", color: "#fff", borderRadius: "100px", padding: "2px 10px", fontSize: "12px" }}>{packets.length}</span>}
          </h3>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
            <thead>
              <tr style={{ backgroundColor: "#f8fafc", borderBottom: "1px solid var(--border)" }}>
                <th style={{ padding: "12px 20px", textAlign: "left", fontWeight: 600, color: "var(--muted)", whiteSpace: "nowrap" }}>Packet / TRN</th>
                <th style={{ padding: "12px 20px", textAlign: "left", fontWeight: 600, color: "var(--muted)" }}>Current Ticket</th>
                <th style={{ padding: "12px 20px", textAlign: "left", fontWeight: 600, color: "var(--muted)" }}>Matrix Reply</th>
                <th style={{ padding: "12px 20px", textAlign: "left", fontWeight: 600, color: "var(--muted)" }}>Reply Date</th>
                <th style={{ padding: "12px 20px", textAlign: "left", fontWeight: 600, color: "var(--muted)" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ padding: "48px", textAlign: "center", color: "var(--muted)" }}>
                    <Loader2 size={24} className="spin" style={{ display: "block", margin: "0 auto 8px" }} />
                    Loading packets...
                  </td>
                </tr>
              ) : packets.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: "48px", textAlign: "center", color: "var(--muted)" }}>
                    <FileText size={32} style={{ display: "block", margin: "0 auto 8px", opacity: 0.3 }} />
                    No packets found with "Kindly file to correct tracker" replies.
                  </td>
                </tr>
              ) : (
                packets.map(packet => (
                  <tr key={packet.id} style={{ borderBottom: "1px solid var(--border)" }}>
                    <td style={{ padding: "14px 20px" }}>
                      <div style={{ fontWeight: 600, fontFamily: "monospace", fontSize: "13px" }}>{packet.packetCode}</div>
                      {packet.issueCategory && <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px" }}>{packet.issueCategory}</div>}
                    </td>
                    <td style={{ padding: "14px 20px" }}>
                      {packet.ticketNumber ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "rgba(59,130,246,0.1)", color: "var(--primary)", padding: "4px 8px", borderRadius: "100px", fontSize: "12px", fontWeight: 600 }}>
                          <ExternalLink size={12} /> #{packet.ticketNumber}
                        </span>
                      ) : (
                        <span style={{ color: "var(--muted)", fontSize: "12px" }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: "14px 20px", maxWidth: "400px" }}>
                      <div style={{ fontSize: "13px", color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "6px", padding: "8px 10px", lineHeight: "1.5" }}>
                        {packet.latestMatrixReply}
                      </div>
                      {packet.latestMatrixReplyAuthor && (
                        <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px" }}>— {packet.latestMatrixReplyAuthor}</div>
                      )}
                    </td>
                    <td style={{ padding: "14px 20px", whiteSpace: "nowrap", color: "var(--muted)", fontSize: "13px" }}>
                      {packet.latestMatrixReplyDate ? new Date(packet.latestMatrixReplyDate).toLocaleDateString() : "—"}
                    </td>
                    <td style={{ padding: "14px 20px" }}>
                      <button
                        onClick={() => openModal(packet)}
                        disabled={batchRefiling}
                        className="btn btn-primary"
                        style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", padding: "8px 14px" }}
                      >
                        <Send size={14} /> File to Correct Tracker
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refile All Confirmation Modal */}
      {showRefileAllModal && (
        <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={() => setShowRefileAllModal(false)}>
          <div style={{ backgroundColor: "var(--surface)", borderRadius: "12px", width: "100%", maxWidth: "520px", boxShadow: "0 20px 60px rgba(0,0,0,0.3)", overflow: "hidden" }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "var(--text)" }}>
                Confirm Refile All ({packets.length})
              </h2>
              <button onClick={() => setShowRefileAllModal(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", padding: "4px" }}>
                <X size={20} />
              </button>
            </div>
            <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <p style={{ margin: 0, fontSize: "14px", color: "var(--text)", lineHeight: 1.5 }}>
                This will file <strong>{packets.length}</strong> new Matrix ticket(s) automatically under their detected target tracker:
              </p>
              <div style={{ background: "#f8fafc", border: "1px solid var(--border)", borderRadius: "8px", padding: "10px 14px", fontSize: "13px", display: "flex", flexDirection: "column", gap: "4px" }}>
                {Object.entries(
                  packets.reduce<Record<string, number>>((acc, p) => {
                    const t = resolvePacketDefaults(p).defaultTrackerName;
                    acc[t] = (acc[t] || 0) + 1;
                    return acc;
                  }, {})
                ).map(([name, count]) => (
                  <div key={name} style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>{name}</span>
                    <strong>{count} packet{count === 1 ? "" : "s"}</strong>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <label style={{ fontSize: "13px", fontWeight: 600 }}>Assignee (optional override)</label>
                <select className="input" value={batchAssigneeId} onChange={e => setBatchAssigneeId(e.target.value ? Number(e.target.value) : "")}>
                  <option value="">Auto-detect by remarks (Aaron / Joshua)</option>
                  {assigneesList.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <label style={{ fontSize: "13px", fontWeight: 600 }}>Category (optional override)</label>
                <select className="input" value={batchCategoryName} onChange={e => setBatchCategoryName(e.target.value)}>
                  <option value="">Auto-detect by remarks/reply (With PSN / NO PSN / MVS Concerns)</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                <button type="button" onClick={() => setShowRefileAllModal(false)} className="btn btn-outline">Cancel</button>
                <button type="button" onClick={executeRefileAll} className="btn btn-primary" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Send size={15} />
                  Start Refile All ({packets.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filing Modal */}
      {selectedPacket && (
        <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={() => !submitting && setSelectedPacket(null)}>
          <div style={{ backgroundColor: "var(--surface)", borderRadius: "12px", width: "100%", maxWidth: "640px", maxHeight: "90vh", overflow: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }} onClick={e => e.stopPropagation()}>
            {/* Modal Header */}
            <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 700, color: "var(--text)" }}>File to Correct Tracker</h2>
                <p style={{ margin: 0, fontSize: "13px", color: "var(--muted)", fontFamily: "monospace" }}>{selectedPacket.packetCode}</p>
              </div>
              {!submitting && (
                <button onClick={() => setSelectedPacket(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", padding: "4px" }}>
                  <X size={20} />
                </button>
              )}
            </div>

            {/* Matrix Reply Preview */}
            <div style={{ margin: "16px 24px 0", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "12px 14px" }}>
              <div style={{ fontSize: "11px", fontWeight: 600, color: "#92400e", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "6px" }}>Matrix Reply</div>
              <div style={{ fontSize: "13px", color: "#b45309", lineHeight: "1.5" }}>{selectedPacket.latestMatrixReply}</div>
            </div>

            {/* Form */}
            <form onSubmit={handleFileToMatrix} style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: "14px" }}>
              {/* Tracker */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <label style={{ width: "120px", fontSize: "13px", fontWeight: 500, textAlign: "right", marginTop: "8px", flexShrink: 0 }}>Tracker <span style={{ color: "var(--danger)" }}>*</span></label>
                <select className="input" style={{ flex: 1 }} value={trackerId} onChange={e => handleTrackerChange(Number(e.target.value))} required>
                  <option value="">Select tracker...</option>
                  {trackersList.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>

              {/* Subject */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <label style={{ width: "120px", fontSize: "13px", fontWeight: 500, textAlign: "right", marginTop: "8px", flexShrink: 0 }}>Subject <span style={{ color: "var(--danger)" }}>*</span></label>
                <input className="input" style={{ flex: 1 }} value={subject} onChange={e => setSubject(e.target.value)} required />
              </div>

              {/* Description */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <label style={{ width: "120px", fontSize: "13px", fontWeight: 500, textAlign: "right", marginTop: "8px", flexShrink: 0 }}>Description</label>
                <div style={{ flex: 1, border: "1px solid var(--border)", borderRadius: "4px" }}>
                  <div style={{ padding: "6px", borderBottom: "1px solid var(--border)", background: "#f8fafc", fontSize: "12px", display: "flex", gap: "8px" }}>
                    <span style={{ fontWeight: 600, color: "var(--accent)" }}>Edit</span>
                  </div>
                  <textarea className="input" style={{ width: "100%", border: "none", borderTopLeftRadius: 0, borderTopRightRadius: 0, resize: "vertical" }} rows={5} value={description} onChange={e => setDescription(e.target.value)} />
                </div>
              </div>

              {/* Assignee */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <label style={{ width: "120px", fontSize: "13px", fontWeight: 500, textAlign: "right", marginTop: "8px", flexShrink: 0 }}>Assignee <span style={{ color: "var(--danger)" }}>*</span></label>
                <select className="input" style={{ flex: 1 }} value={assigneeId} onChange={e => setAssigneeId(Number(e.target.value))} required>
                  <option value="">Select assignee...</option>
                  {assigneesList.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>

              {/* Category */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <label style={{ width: "120px", fontSize: "13px", fontWeight: 500, textAlign: "right", marginTop: "8px", flexShrink: 0 }}>Category <span style={{ color: "var(--danger)" }}>*</span></label>
                <select className="input" style={{ flex: 1 }} value={categoryId as string} onChange={e => handleCategoryChange(e.target.value)} required>
                  <option value="">Select category...</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              {/* Dates */}
              <div style={{ display: "flex", gap: "12px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: "8px", flex: 1 }}>
                  <label style={{ width: "120px", fontSize: "13px", fontWeight: 500, textAlign: "right", marginTop: "8px", flexShrink: 0 }}>Start Date</label>
                  <input className="input" type="date" style={{ flex: 1 }} value={startDate} onChange={e => setStartDate(e.target.value)} />
                </div>
                <div style={{ display: "flex", alignItems: "flex-start", gap: "8px", flex: 1 }}>
                  <label style={{ width: "80px", fontSize: "13px", fontWeight: 500, textAlign: "right", marginTop: "8px", flexShrink: 0 }}>Due Date</label>
                  <input className="input" type="date" style={{ flex: 1 }} value={dueDate} onChange={e => setDueDate(e.target.value)} />
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                <button type="button" onClick={() => setSelectedPacket(null)} className="btn btn-outline" disabled={submitting}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {submitting ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
                  {submitting ? "Filing..." : "Create Ticket"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `.spin { animation: spin 1s linear infinite; } @keyframes spin { 100% { transform: rotate(360deg); } }` }} />
    </div>
  );
}
