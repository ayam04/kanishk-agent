import { Users, Mail, MessageSquare, Calendar, TrendingUp, Clock } from "lucide-react";

const stats = [
  {
    name: "Total Leads",
    value: "0",
    change: "+0%",
    changeType: "positive" as const,
    icon: Users,
  },
  {
    name: "Emails Sent",
    value: "0",
    change: "+0%",
    changeType: "positive" as const,
    icon: Mail,
  },
  {
    name: "Replies",
    value: "0",
    change: "+0%",
    changeType: "positive" as const,
    icon: MessageSquare,
  },
  {
    name: "Meetings Booked",
    value: "0",
    change: "+0%",
    changeType: "positive" as const,
    icon: Calendar,
  },
];

export default function DashboardPage() {
  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-1">
          Overview of your AI SDR performance
        </p>
      </div>

      {/* Stats Grid */}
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
              <span
                className={`text-sm font-medium ${
                  stat.changeType === "positive"
                    ? "text-green-600"
                    : "text-red-600"
                }`}
              >
                {stat.change}
              </span>
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
              <p className="text-sm text-gray-500">{stat.name}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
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

      {/* Pipeline Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Activity */}
        <div className="bg-white rounded-xl border p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Recent Activity
          </h2>
          <div className="space-y-4">
            <div className="flex items-center gap-4 text-sm text-gray-500">
              <Clock className="h-4 w-4" />
              <p>No recent activity. Start by sourcing some leads!</p>
            </div>
          </div>
        </div>

        {/* Pipeline Stages */}
        <div className="bg-white rounded-xl border p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Pipeline Overview
          </h2>
          <div className="space-y-3">
            {[
              { stage: "New Leads", count: 0, color: "bg-gray-200" },
              { stage: "Approved", count: 0, color: "bg-blue-200" },
              { stage: "Emailing", count: 0, color: "bg-purple-200" },
              { stage: "Replied", count: 0, color: "bg-green-200" },
              { stage: "Meeting Booked", count: 0, color: "bg-peach-200" },
            ].map((item) => (
              <div key={item.stage} className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${item.color}`} />
                <span className="text-sm text-gray-600 flex-1">
                  {item.stage}
                </span>
                <span className="text-sm font-medium text-gray-900">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
