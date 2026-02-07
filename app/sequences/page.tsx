"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Mail,
  Play,
  Pause,
  Edit,
  Eye,
  Clock,
  Loader2,
  X,
  Check,
  AlertCircle,
  CheckSquare,
  Square,
  Send,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useToast } from "@/lib/hooks/use-toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface Sequence {
  id: string;
  leadId: string;
  primaryAngle: string | null;
  secondaryAngle: string | null;
  tertiaryAngle: string | null;
  email1Subject: string | null;
  email1Body: string | null;
  email2Subject: string | null;
  email2Body: string | null;
  email3Subject: string | null;
  email3Body: string | null;
  email4Subject: string | null;
  email4Body: string | null;
  email5Subject: string | null;
  email5Body: string | null;
  status: string;
  currentEmail: number;
  nextSendAt: string | null;
  createdAt: string;
  lead?: {
    firstName: string;
    lastName: string;
    email: string;
    jobTitle: string;
    schoolName: string;
  };
}

const statusColors: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  pending_review: "bg-yellow-50 text-yellow-700",
  approved: "bg-blue-50 text-blue-700",
  active: "bg-green-50 text-green-700",
  paused: "bg-orange-50 text-orange-700",
  completed: "bg-purple-50 text-purple-700",
  stopped: "bg-red-50 text-red-700",
};

export default function SequencesPage() {
  const { toast } = useToast();
  const [sequences, setSequences] = useState<Sequence[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSequence, setSelectedSequence] = useState<Sequence | null>(null);
  const [isApproving, setIsApproving] = useState<string | null>(null);

  // Selection state for bulk actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkApproving, setIsBulkApproving] = useState(false);

  // Sending state
  const [isSending, setIsSending] = useState(false);
  const [sendingStatus, setSendingStatus] = useState<string | null>(null);
  const [sendingError, setSendingError] = useState<string | null>(null);

  // Delete state
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    fetchSequences();
  }, []);

  const fetchSequences = async () => {
    try {
      const response = await fetch("/api/sequences");
      const data = await response.json();
      setSequences(data.sequences || []);
    } catch (error) {
      toast({ title: "Failed to load sequences", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleApprove = async (sequenceId: string) => {
    setIsApproving(sequenceId);
    try {
      const response = await fetch(`/api/sequences/${sequenceId}/approve`, {
        method: "POST",
      });
      if (response.ok) {
        // Update local state
        setSequences(sequences.map(s =>
          s.id === sequenceId ? { ...s, status: "approved" } : s
        ));
        toast({ title: "Sequence approved" });
      }
    } catch (error) {
      toast({ title: "Failed to approve sequence", variant: "destructive" });
    } finally {
      setIsApproving(null);
    }
  };

  // Bulk approve selected sequences
  const handleBulkApprove = async () => {
    if (selectedIds.size === 0) return;

    setIsBulkApproving(true);
    try {
      const response = await fetch("/api/sequences/approve-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sequenceIds: Array.from(selectedIds) }),
      });

      if (response.ok) {
        const data = await response.json();
        // Update local state
        setSequences(sequences.map(s =>
          selectedIds.has(s.id) ? { ...s, status: "approved" } : s
        ));
        setSelectedIds(new Set());
      }
    } catch (error) {
      toast({ title: "Failed to bulk approve", variant: "destructive" });
    } finally {
      setIsBulkApproving(false);
    }
  };

  // Approve all pending sequences
  const handleApproveAll = async () => {
    setIsBulkApproving(true);
    try {
      const response = await fetch("/api/sequences/approve-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approveAll: true }),
      });

      if (response.ok) {
        // Refresh to get updated statuses
        await fetchSequences();
        setSelectedIds(new Set());
      }
    } catch (error) {
      toast({ title: "Failed to approve all", variant: "destructive" });
    } finally {
      setIsBulkApproving(false);
    }
  };

  // Start sending approved sequences
  const handleStartApproved = async () => {
    const approvedSequences = sequences.filter(s => s.status === "approved");
    if (approvedSequences.length === 0) return;

    setIsSending(true);
    setSendingStatus(`Starting ${approvedSequences.length} approved sequence(s)...`);
    setSendingError(null);

    try {
      const response = await fetch("/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sequenceIds: approvedSequences.map(s => s.id),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to send emails");
      }

      // Show results
      const successCount = data.results?.filter((r: { success: boolean }) => r.success).length || 0;
      const failCount = data.results?.filter((r: { success: boolean }) => !r.success).length || 0;

      if (failCount > 0) {
        const errors = data.results
          ?.filter((r: { success: boolean; error?: string }) => !r.success)
          .map((r: { error?: string }) => r.error)
          .join(", ");
        setSendingError(`${failCount} failed: ${errors}`);
      }

      setSendingStatus(`Successfully sent ${successCount} email(s)`);
      await fetchSequences();

      // Clear status after a few seconds
      setTimeout(() => {
        setSendingStatus(null);
        setSendingError(null);
      }, 5000);

    } catch (error) {
      toast({ title: "Failed to send emails", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
      setSendingError(error instanceof Error ? error.message : "Failed to send emails");
      setSendingStatus(null);
    } finally {
      setIsSending(false);
    }
  };

  // Start a single sequence
  const handleStartSingle = async (sequenceId: string) => {
    setIsSending(true);
    setSendingStatus("Sending email...");
    setSendingError(null);

    try {
      const response = await fetch("/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sequenceIds: [sequenceId] }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to send email");
      }

      const result = data.results?.[0];
      if (result?.success) {
        setSendingStatus("Email sent successfully!");
      } else {
        setSendingError(result?.error || "Failed to send");
      }

      await fetchSequences();

      setTimeout(() => {
        setSendingStatus(null);
        setSendingError(null);
      }, 3000);

    } catch (error) {
      toast({ title: "Failed to send email", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
      setSendingError(error instanceof Error ? error.message : "Failed to send email");
      setSendingStatus(null);
    } finally {
      setIsSending(false);
    }
  };

  // Selection handlers
  const toggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const pendingSequences = sequences.filter(
    s => s.status === "pending_review" || s.status === "draft"
  );

  const toggleSelectAllPending = () => {
    const pendingIds = pendingSequences.map(s => s.id);
    const allPendingSelected = pendingIds.every(id => selectedIds.has(id));

    if (allPendingSelected) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        pendingIds.forEach(id => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        pendingIds.forEach(id => next.add(id));
        return next;
      });
    }
  };

  // Bulk delete sequences
  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;

    setIsDeleting(true);
    try {
      const response = await fetch("/api/sequences", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });

      if (!response.ok) throw new Error("Failed to delete sequences");

      const data = await response.json();
      await fetchSequences();
      setSelectedIds(new Set());
      toast({ title: `${data.deletedCount} sequence(s) deleted` });
    } catch (err) {
      toast({
        title: "Failed to delete sequences",
        description: err instanceof Error ? err.message : "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Delete a single sequence
  const handleDeleteSequence = async (id: string) => {
    try {
      const response = await fetch("/api/sequences", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [id] }),
      });

      if (!response.ok) throw new Error("Failed to delete sequence");

      await fetchSequences();
      toast({ title: "Sequence deleted" });
    } catch (err) {
      toast({
        title: "Failed to delete sequence",
        variant: "destructive",
      });
    }
  };

  // Calculate stats
  const stats = {
    pending_review: sequences.filter(s => s.status === "pending_review" || s.status === "draft").length,
    approved: sequences.filter(s => s.status === "approved").length,
    active: sequences.filter(s => s.status === "active").length,
    completed: sequences.filter(s => s.status === "completed").length,
  };

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Email Sequences</h1>
          <p className="text-gray-500 mt-1">
            Review and manage your outreach campaigns
          </p>
        </div>
        <div className="flex gap-3">
          {/* Bulk Approve Actions */}
          {stats.pending_review > 0 && (
            <>
              <Button
                variant="outline"
                onClick={handleBulkApprove}
                disabled={selectedIds.size === 0 || isBulkApproving}
              >
                {isBulkApproving ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Check className="h-4 w-4 mr-2" />
                )}
                Approve Selected ({selectedIds.size})
              </Button>
              <Button
                variant="outline"
                onClick={handleApproveAll}
                disabled={isBulkApproving}
                className="text-green-600 border-green-200 hover:bg-green-50"
              >
                {isBulkApproving ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <CheckSquare className="h-4 w-4 mr-2" />
                )}
                Approve All Pending ({stats.pending_review})
              </Button>
            </>
          )}
          <Button
            disabled={stats.approved === 0 || isSending}
            onClick={handleStartApproved}
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Send className="h-4 w-4 mr-2" />
            )}
            Start Approved ({stats.approved})
          </Button>
          {selectedIds.size > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  disabled={isDeleting}
                  className="text-red-600 border-red-200 hover:bg-red-50"
                >
                  {isDeleting ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4 mr-2" />
                  )}
                  Delete Selected ({selectedIds.size})
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {selectedIds.size} sequence(s)?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete the selected email sequences and their associated messages. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-red-600 hover:bg-red-700"
                    onClick={handleDeleteSelected}
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Link href="/sequences/builder">
            <Button variant="outline">
              <Plus className="h-4 w-4 mr-2" />
              Create Template
            </Button>
          </Link>
        </div>
      </div>

      {/* Sending Status/Error */}
      {(sendingStatus || sendingError) && (
        <div className={`border rounded-lg p-4 mb-6 flex items-center gap-3 ${
          sendingError
            ? "bg-red-50 border-red-200"
            : "bg-green-50 border-green-200"
        }`}>
          {isSending ? (
            <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />
          ) : sendingError ? (
            <AlertCircle className="h-5 w-5 text-red-500" />
          ) : (
            <Check className="h-5 w-5 text-green-500" />
          )}
          <div className="flex-1">
            {sendingStatus && (
              <span className={sendingError ? "text-gray-700" : "text-green-700"}>
                {sendingStatus}
              </span>
            )}
            {sendingError && (
              <p className="text-red-600 text-sm mt-1">{sendingError}</p>
            )}
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Pending Review", count: stats.pending_review, color: "text-yellow-600" },
          { label: "Approved", count: stats.approved, color: "text-blue-600" },
          { label: "Active", count: stats.active, color: "text-green-600" },
          { label: "Completed", count: stats.completed, color: "text-purple-600" },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl border p-4">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className={`text-2xl font-bold ${stat.color}`}>{stat.count}</p>
          </div>
        ))}
      </div>

      {/* Sequences List */}
      <div className="bg-white rounded-xl border shadow-sm">
        {sequences.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <Mail className="h-6 w-6 text-gray-400" />
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No sequences yet
            </h3>
            <p className="text-gray-500 mb-6 max-w-sm mx-auto">
              Select leads and click &quot;Generate Emails&quot; to create sequences.
            </p>
            <Button variant="outline" asChild>
              <a href="/leads">Go to Leads</a>
            </Button>
          </div>
        ) : (
          <div className="divide-y">
            {/* Select All Header for Pending */}
            {pendingSequences.length > 0 && (
              <div className="p-3 bg-yellow-50 border-b border-yellow-100 flex items-center gap-3">
                <button
                  onClick={toggleSelectAllPending}
                  className="flex items-center gap-2 text-sm text-yellow-700 hover:text-yellow-800"
                >
                  {pendingSequences.every(s => selectedIds.has(s.id)) ? (
                    <CheckSquare className="h-4 w-4" />
                  ) : (
                    <Square className="h-4 w-4" />
                  )}
                  Select all {pendingSequences.length} pending sequences
                </button>
              </div>
            )}

            {sequences.map((sequence) => {
              const isPending = sequence.status === "draft" || sequence.status === "pending_review";

              return (
                <div
                  key={sequence.id}
                  className={`p-4 hover:bg-gray-50 transition-colors ${
                    selectedIds.has(sequence.id) ? "bg-blue-50" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      {/* Checkbox for selection */}
                      <button
                        onClick={() => toggleSelection(sequence.id)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        {selectedIds.has(sequence.id) ? (
                          <CheckSquare className="h-5 w-5 text-blue-600" />
                        ) : (
                          <Square className="h-5 w-5" />
                        )}
                      </button>

                      <div className="w-10 h-10 bg-peach-100 rounded-full flex items-center justify-center">
                        <span className="text-peach-600 font-medium text-sm">
                          {sequence.lead?.firstName?.[0] || "?"}
                          {sequence.lead?.lastName?.[0] || ""}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">
                          {sequence.lead?.firstName || "Unknown"} {sequence.lead?.lastName || "Lead"}
                        </p>
                        <p className="text-sm text-gray-500" title={`${sequence.lead?.schoolName || "Unknown School"} • ${sequence.lead?.jobTitle || "Unknown Role"}`}>
                          {sequence.lead?.schoolName || "Unknown School"} • {sequence.lead?.jobTitle || "Unknown Role"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      {/* Progress */}
                      <div className="flex items-center gap-2">
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((email) => (
                            <div
                              key={email}
                              className={`w-2 h-2 rounded-full ${
                                email <= (sequence.currentEmail || 1)
                                  ? "bg-peach-500"
                                  : "bg-gray-200"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-sm text-gray-500">
                          {sequence.currentEmail || 1}/5
                        </span>
                      </div>

                      {/* Status */}
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          statusColors[sequence.status] || statusColors.draft
                        }`}
                      >
                        {sequence.status?.replace("_", " ") || "draft"}
                      </span>

                      {/* Actions */}
                      <div className="flex items-center gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => setSelectedSequence(sequence)}
                              aria-label="Preview sequence"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Preview sequence</TooltipContent>
                        </Tooltip>
                        {isPending && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => handleApprove(sequence.id)}
                                disabled={isApproving === sequence.id}
                                aria-label="Approve sequence"
                              >
                                {isApproving === sequence.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Check className="h-4 w-4 text-green-600" />
                                )}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Approve</TooltipContent>
                          </Tooltip>
                        )}
                        {sequence.status === "active" ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Pause sequence">
                                <Pause className="h-4 w-4 text-orange-600" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Pause</TooltipContent>
                          </Tooltip>
                        ) : sequence.status === "approved" ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => handleStartSingle(sequence.id)}
                                disabled={isSending}
                                aria-label="Start sending"
                              >
                                <Play className="h-4 w-4 text-green-600" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Start sending</TooltipContent>
                          </Tooltip>
                        ) : null}
                        <AlertDialog>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Delete sequence">
                                  <Trash2 className="h-4 w-4 text-red-600" />
                                </Button>
                              </AlertDialogTrigger>
                            </TooltipTrigger>
                            <TooltipContent>Delete</TooltipContent>
                          </Tooltip>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete sequence?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently delete the email sequence for {sequence.lead?.firstName} {sequence.lead?.lastName}. This cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-red-600 hover:bg-red-700"
                                onClick={() => handleDeleteSequence(sequence.id)}
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </div>

                  {/* Email preview */}
                  <div className="mt-3 pl-20">
                    <p className="text-sm text-gray-600">
                      <span className="font-medium">Subject:</span>{" "}
                      {sequence.email1Subject || "No subject"}
                    </p>
                    <div className="flex items-center gap-4 mt-1 text-xs text-gray-400">
                      <span>
                        Angles: {sequence.primaryAngle || "None"}, {sequence.secondaryAngle || "None"}, {sequence.tertiaryAngle || "None"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Email Preview Modal */}
      <Dialog open={!!selectedSequence} onOpenChange={(open) => !open && setSelectedSequence(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Sequence for {selectedSequence?.lead?.firstName} {selectedSequence?.lead?.lastName}
            </DialogTitle>
            <p className="text-sm text-gray-500">{selectedSequence?.lead?.email}</p>
          </DialogHeader>

          <div className="space-y-6">
            {selectedSequence && [1, 2, 3, 4, 5].map((num) => {
              const subject = selectedSequence[`email${num}Subject` as keyof Sequence];
              const body = selectedSequence[`email${num}Body` as keyof Sequence];

              return (
                <div key={num} className="border rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2 py-0.5 bg-peach-100 text-peach-700 rounded text-xs font-medium">
                      Email {num}
                    </span>
                    {num === 2 && selectedSequence.primaryAngle && (
                      <span className="text-xs text-gray-500">{selectedSequence.primaryAngle}</span>
                    )}
                    {num === 3 && selectedSequence.secondaryAngle && (
                      <span className="text-xs text-gray-500">{selectedSequence.secondaryAngle}</span>
                    )}
                    {num === 4 && selectedSequence.tertiaryAngle && (
                      <span className="text-xs text-gray-500">{selectedSequence.tertiaryAngle}</span>
                    )}
                  </div>
                  <p className="font-medium text-gray-900 mb-2">
                    {(subject as string) || "No subject"}
                  </p>
                  <p className="text-sm text-gray-600 whitespace-pre-wrap">
                    {(body as string) || "No body"}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button variant="outline" onClick={() => setSelectedSequence(null)}>
              Close
            </Button>
            {selectedSequence && (selectedSequence.status === "draft" || selectedSequence.status === "pending_review") && (
              <Button
                onClick={() => {
                  handleApprove(selectedSequence.id);
                  setSelectedSequence(null);
                }}
              >
                <Check className="h-4 w-4 mr-2" />
                Approve Sequence
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
