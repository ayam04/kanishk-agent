"use client";

import { useState, useEffect } from "react";
import { Users, Mail, MessageSquare, Calendar, Clock, RefreshCw } from "lucide-react";

interface DashboardData {
  leads: { total: number; byStatus: Record<string, number> };
  emailsSent: number;
  replies: number;
  meetingsBooked: number;
  recentActivity: {
    type: "inbound" | "outbound";
    leadName: string;
    subject: string;
    date: string;
  }[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/dashboard");
      const json = await res.json();
      if (!json.error) setData(json);
    } catch {
      console.error("Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const stats = [
    {
      name: "Total Leads",
      value: data?.leads.total ?? 0,
      icon: Users,
    },
    {
      name: "Emails Sent",
      value: data?.emailsSent ?? 0,
      icon: Mail,
    },
    {
      name: "Replies",
      value: data?.replies ?? 0,
      icon: MessageSquare,
    },
    {
      name: "Meetings Booked",
      value: data?.meetingsBooked ?? 0,
      icon: Calendar,
    },
  ];

  const pipeline = [
    { stage: "New Leads", key: "new", color: "bg-gray-200" },
    { stage: "Approved", key: "approved", color: "bg-blue-200" },
    { stage: "Emailing", key: "emailing", color: "bg-purple-200" },
    { stage: "Replied", key: "replied", color: "bg-green-200" },
    { stage: "Meeting Booked", key: "meeting_booked", color: "bg-peach-200" },
  ];

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500 mt-1">
            Overview of your AI SDR performance
          </p>
        </div>
        <button
          onClick={fetchDashboard}
          disabled={loading}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
          aria-label="Refresh dashboard"
        >
          <RefreshCw className={`h-4 w-4 text-gray-500 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {stats.map((stat) => (
          <div
            key={stat.name}
            className="bg-white rounded-xl border p-6 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="p-2 bg-peach-50 rounded-lg">
                <stat.icon className="h-5 w-5 text-peach-600" />
              </div>
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold text-gray-900">
                {loading ? (
                  <span className="inline-block w-12 h-7 bg-gray-100 rounded animate-pulse" />
                ) : (
                  stat.value
                )}
              </p>
              <p className="text-sm text-gray-500">{stat.name}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border p-6 shadow-sm mb-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <a
            href="/leads"
            className="flex items-center gap-4 p-4 border rounded-lg hover:bg-gray-50 transition-colors"
          >
            <div className="p-3 bg-blue-50 rounded-lg">
              <Users className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <p className="font-medium text-gray-900">Source Leads</p>
              <p className="text-sm text-gray-500">
                Find new prospects with AI
              </p>
            </div>
          </a>
          <a
            href="/sequences"
            className="flex items-center gap-4 p-4 border rounded-lg hover:bg-gray-50 transition-colors"
          >
            <div className="p-3 bg-purple-50 rounded-lg">
              <Mail className="h-6 w-6 text-purple-600" />
            </div>
            <div>
              <p className="font-medium text-gray-900">Generate Emails</p>
              <p className="text-sm text-gray-500">
                Create personalized sequences
              </p>
            </div>
          </a>
          <a
            href="/inbox"
            className="flex items-center gap-4 p-4 border rounded-lg hover:bg-gray-50 transition-colors"
          >
            <div className="p-3 bg-green-50 rounded-lg">
              <MessageSquare className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="font-medium text-gray-900">Check Inbox</p>
              <p className="text-sm text-gray-500">Review and respond to replies</p>
            </div>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Recent Activity
          </h2>
          <div className="space-y-4">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 bg-gray-50 rounded animate-pulse" />
                ))}
              </div>
            ) : data?.recentActivity && data.recentActivity.length > 0 ? (
              data.recentActivity.map((item, i) => (
                <div key={i} className="flex items-start gap-3 text-sm">
                  <div className={`mt-0.5 p-1.5 rounded-lg ${item.type === "inbound" ? "bg-green-50" : "bg-blue-50"}`}>
                    {item.type === "inbound" ? (
                      <MessageSquare className="h-3.5 w-3.5 text-green-600" />
                    ) : (
                      <Mail className="h-3.5 w-3.5 text-blue-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-gray-900 truncate">
                      <span className="font-medium">{item.leadName}</span>
                      {" "}
                      {item.type === "inbound" ? "replied" : "was emailed"}
                    </p>
                    <p className="text-gray-500 truncate">{item.subject}</p>
                  </div>
                  <span className="text-xs text-gray-400 whitespace-nowrap">
                    {new Date(item.date).toLocaleDateString()}
                  </span>
                </div>
              ))
            ) : (
              <div className="flex items-center gap-4 text-sm text-gray-500">
                <Clock className="h-4 w-4" />
                <p>No recent activity. Start by sourcing some leads!</p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Pipeline Overview
          </h2>
          <div className="space-y-3">
            {pipeline.map((item) => {
              const count = data?.leads.byStatus[item.key] ?? 0;
              const total = data?.leads.total || 1;
              const pct = Math.round((count / total) * 100);
              return (
                <div key={item.stage}>
                  <div className="flex items-center gap-3 mb-1">
                    <div className={`w-3 h-3 rounded-full ${item.color}`} />
                    <span className="text-sm text-gray-600 flex-1">
                      {item.stage}
                    </span>
                    <span className="text-sm font-medium text-gray-900">
                      {loading ? (
                        <span className="inline-block w-6 h-4 bg-gray-100 rounded animate-pulse" />
                      ) : (
                        count
                      )}
                    </span>
                  </div>
                  <div className="ml-6 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${item.color}`}
                      style={{ width: loading ? "0%" : `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
