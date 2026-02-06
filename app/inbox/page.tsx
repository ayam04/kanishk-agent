"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Inbox,
  Send,
  Archive,
  Trash2,
  Reply,
  Star,
  Sparkles,
  RefreshCw,
  CheckCircle,
  Calendar,
  AlertCircle,
} from "lucide-react";

interface InboxMessage {
  id: string;
  leadId: string;
  direction: "inbound" | "outbound";
  fromEmail: string;
  toEmail: string;
  subject: string;
  body: string;
  aiDraftReply?: string;
  isRead: boolean;
  receivedAt: string;
  lead?: {
    firstName: string;
    lastName: string;
    schoolName: string;
    jobTitle: string;
  };
  meetingReadiness?: {
    isReady: boolean;
    confidence: number;
    reason: string;
    scenario: "they_initiated" | "they_confirmed";
  };
}

export default function InboxPage() {
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<InboxMessage | null>(null);
  const [filter, setFilter] = useState<"all" | "unread" | "needs_reply">("all");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [draftReply, setDraftReply] = useState("");
  const [showReplyEditor, setShowReplyEditor] = useState(false);

  // Fetch messages
  const fetchMessages = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filter === "unread") params.set("unread", "true");
      if (filter === "needs_reply") params.set("needsReply", "true");

      const response = await fetch(`/api/inbox?${params.toString()}`);
      const data = await response.json();

      if (data.messages) {
        setMessages(data.messages);
      }
    } catch (error) {
      console.error("Failed to fetch messages:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMessages();
  }, [filter]);

  // Mark as read when selected
  useEffect(() => {
    if (selectedMessage && !selectedMessage.isRead) {
      fetch(`/api/inbox/${selectedMessage.id}/read`, {
        method: "POST",
      }).then(() => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === selectedMessage.id ? { ...m, isRead: true } : m
          )
        );
      });
    }

    // Set draft reply if AI generated one
    if (selectedMessage?.aiDraftReply) {
      setDraftReply(selectedMessage.aiDraftReply);
    } else {
      setDraftReply("");
    }
    setShowReplyEditor(false);
  }, [selectedMessage]);

  // Generate AI reply
  const handleGenerateReply = async () => {
    if (!selectedMessage) return;

    setGenerating(true);
    try {
      const response = await fetch(`/api/inbox/${selectedMessage.id}/draft`, {
        method: "POST",
      });
      const data = await response.json();

      if (data.draft) {
        setDraftReply(data.draft);
        setShowReplyEditor(true);
        // Update message with draft
        setMessages((prev) =>
          prev.map((m) =>
            m.id === selectedMessage.id
              ? { ...m, aiDraftReply: data.draft, meetingReadiness: data.meetingReadiness }
              : m
          )
        );
        setSelectedMessage((prev) =>
          prev ? { ...prev, aiDraftReply: data.draft, meetingReadiness: data.meetingReadiness } : null
        );
      }
    } catch (error) {
      console.error("Failed to generate reply:", error);
    } finally {
      setGenerating(false);
    }
  };

  // Send reply
  const handleSendReply = async () => {
    if (!selectedMessage || !draftReply.trim()) return;

    setSending(true);
    try {
      const response = await fetch(`/api/inbox/${selectedMessage.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draftReply }),
      });

      if (response.ok) {
        // Remove from list or mark as replied
        setMessages((prev) => prev.filter((m) => m.id !== selectedMessage.id));
        setSelectedMessage(null);
        setDraftReply("");
        setShowReplyEditor(false);
      }
    } catch (error) {
      console.error("Failed to send reply:", error);
    } finally {
      setSending(false);
    }
  };

  const filteredMessages = messages;
  const unreadCount = messages.filter((m) => !m.isRead).length;

  return (
    <div className="flex h-[calc(100vh-2rem)]">
      {/* Message List */}
      <div className="w-96 border-r bg-white flex flex-col">
        {/* Header */}
        <div className="p-4 border-b">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-gray-900">Inbox</h1>
              <p className="text-sm text-gray-500 mt-1">
                {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={fetchMessages}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="p-3 border-b flex gap-2">
          {(["all", "unread", "needs_reply"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 text-sm rounded-full transition-colors ${
                filter === f
                  ? "bg-peach-100 text-peach-700"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              {f === "needs_reply" ? "Needs Reply" : f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-8 text-center">
              <RefreshCw className="h-6 w-6 text-gray-400 animate-spin mx-auto mb-2" />
              <p className="text-sm text-gray-500">Loading messages...</p>
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="p-8 text-center">
              <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                <Inbox className="h-6 w-6 text-gray-400" />
              </div>
              <h3 className="font-medium text-gray-900 mb-2">
                No messages yet
              </h3>
              <p className="text-sm text-gray-500">
                Replies to your outreach will appear here
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {filteredMessages.map((message) => (
                <button
                  key={message.id}
                  onClick={() => setSelectedMessage(message)}
                  className={`w-full p-4 text-left hover:bg-gray-50 transition-colors ${
                    selectedMessage?.id === message.id ? "bg-peach-50" : ""
                  } ${!message.isRead ? "bg-blue-50/50" : ""}`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center flex-shrink-0">
                      <span className="text-gray-600 font-medium text-sm">
                        {message.lead?.firstName?.[0]}
                        {message.lead?.lastName?.[0]}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p
                          className={`font-medium truncate ${
                            !message.isRead ? "text-gray-900" : "text-gray-600"
                          }`}
                        >
                          {message.lead?.firstName} {message.lead?.lastName}
                        </p>
                        <span className="text-xs text-gray-400">
                          {new Date(message.receivedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 truncate">
                        {message.lead?.schoolName}
                      </p>
                      <p className="text-sm text-gray-600 truncate mt-1">
                        {message.subject}
                      </p>
                      <p className="text-xs text-gray-400 truncate">
                        {message.body?.substring(0, 80)}...
                      </p>
                      {message.meetingReadiness?.isReady && (
                        <div className="flex items-center gap-1 mt-1">
                          <Calendar className="h-3 w-3 text-green-600" />
                          <span className="text-xs text-green-600">Ready to book</span>
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Message Detail */}
      <div className="flex-1 bg-gray-50 flex flex-col">
        {selectedMessage ? (
          <>
            {/* Message Header */}
            <div className="bg-white border-b p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    {selectedMessage.subject}
                  </h2>
                  <p className="text-sm text-gray-500">
                    From: {selectedMessage.lead?.firstName} {selectedMessage.lead?.lastName}{" "}
                    &lt;{selectedMessage.fromEmail}&gt;
                  </p>
                  <p className="text-xs text-gray-400">
                    {selectedMessage.lead?.jobTitle} at {selectedMessage.lead?.schoolName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="icon">
                    <Star className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon">
                    <Archive className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Message Body */}
            <div className="flex-1 overflow-auto p-6">
              <div className="bg-white rounded-lg border p-6 max-w-3xl">
                <div className="prose prose-sm max-w-none">
                  <p className="whitespace-pre-wrap">{selectedMessage.body}</p>
                </div>
              </div>

              {/* Meeting Readiness Alert */}
              {selectedMessage.meetingReadiness?.isReady && (
                <div className="mt-4 bg-green-50 rounded-lg border border-green-200 p-4 max-w-3xl">
                  <div className="flex items-center gap-2 mb-2">
                    <Calendar className="h-5 w-5 text-green-600" />
                    <span className="font-medium text-green-900">
                      Ready to Book Meeting
                    </span>
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                      {Math.round(selectedMessage.meetingReadiness.confidence * 100)}% confident
                    </span>
                  </div>
                  <p className="text-sm text-green-800">
                    {selectedMessage.meetingReadiness.reason}
                  </p>
                  <p className="text-xs text-green-600 mt-1">
                    Scenario: {selectedMessage.meetingReadiness.scenario === "they_initiated"
                      ? "They initiated interest in a call"
                      : "They confirmed your meeting request"}
                  </p>
                </div>
              )}

              {/* AI Draft Reply */}
              {(showReplyEditor || selectedMessage.aiDraftReply) && (
                <div className="mt-6 bg-purple-50 rounded-lg border border-purple-200 p-6 max-w-3xl">
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles className="h-4 w-4 text-purple-600" />
                    <span className="font-medium text-purple-900">
                      {showReplyEditor ? "Edit Reply" : "AI Draft Reply"}
                    </span>
                  </div>
                  {showReplyEditor ? (
                    <textarea
                      value={draftReply}
                      onChange={(e) => setDraftReply(e.target.value)}
                      className="w-full h-48 p-3 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder="Write your reply..."
                    />
                  ) : (
                    <p className="text-sm text-gray-700 whitespace-pre-wrap">
                      {selectedMessage.aiDraftReply}
                    </p>
                  )}
                  <div className="flex gap-2 mt-4">
                    <Button
                      size="sm"
                      onClick={handleSendReply}
                      disabled={sending || !draftReply.trim()}
                    >
                      {sending ? (
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4 mr-2" />
                      )}
                      Send Reply
                    </Button>
                    {!showReplyEditor ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowReplyEditor(true)}
                      >
                        Edit Draft
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setShowReplyEditor(false);
                          setDraftReply(selectedMessage.aiDraftReply || "");
                        }}
                      >
                        Cancel Edit
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Reply Box */}
            <div className="bg-white border-t p-4">
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={handleGenerateReply}
                  disabled={generating}
                >
                  {generating ? (
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-2" />
                  )}
                  Generate AI Reply
                </Button>
                <Button onClick={() => setShowReplyEditor(true)}>
                  <Reply className="h-4 w-4 mr-2" />
                  Compose Reply
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Inbox className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">Select a message to view</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
