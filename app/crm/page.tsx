"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Database,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  ExternalLink,
  Settings,
} from "lucide-react";

export default function CRMPage() {
  const [notionConnected, setNotionConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">CRM Sync</h1>
          <p className="text-gray-500 mt-1">
            Manage your Notion CRM integration
          </p>
        </div>
        <Button variant="outline" disabled={!notionConnected || syncing}>
          <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? "animate-spin" : ""}`} />
          Sync Now
        </Button>
      </div>

      {/* Connection Status */}
      <div className="bg-white rounded-xl border p-6 shadow-sm mb-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Notion Connection
        </h2>

        {notionConnected ? (
          <div className="flex items-center gap-3 text-green-600 mb-4">
            <CheckCircle className="h-5 w-5" />
            <span>Connected to Notion workspace</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-gray-500 mb-4">
              <XCircle className="h-5 w-5" />
              <span>Not connected</span>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <h3 className="font-medium text-gray-900 mb-2">
                Setup Instructions
              </h3>
              <ol className="text-sm text-gray-600 space-y-2 list-decimal list-inside">
                <li>
                  Go to{" "}
                  <a
                    href="https://www.notion.so/my-integrations"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-peach-600 hover:underline"
                  >
                    Notion Integrations
                  </a>{" "}
                  and create a new integration
                </li>
                <li>Copy the Internal Integration Token</li>
                <li>
                  Share your Company, CRM, and Tasks databases with the
                  integration
                </li>
                <li>Add the API key and database IDs to your .env file</li>
              </ol>
            </div>
          </div>
        )}

        {/* Database Configuration */}
        <div className="mt-6 space-y-4">
          <h3 className="font-medium text-gray-900">Database IDs</h3>
          <div className="grid gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Company Database ID
              </label>
              <Input
                placeholder="Enter your Company database ID"
                disabled={notionConnected}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                CRM (Contacts) Database ID
              </label>
              <Input
                placeholder="Enter your CRM database ID"
                disabled={notionConnected}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tasks Database ID
              </label>
              <Input
                placeholder="Enter your Tasks database ID"
                disabled={notionConnected}
              />
            </div>
          </div>
          {!notionConnected && (
            <Button onClick={() => setNotionConnected(true)}>
              Connect to Notion
            </Button>
          )}
        </div>
      </div>

      {/* Sync Status */}
      <div className="bg-white rounded-xl border p-6 shadow-sm mb-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Sync Status
        </h2>
        <div className="space-y-3">
          {[
            { name: "Companies synced", count: 0, icon: Database },
            { name: "Contacts synced", count: 0, icon: Database },
            { name: "Tasks created", count: 0, icon: Database },
          ].map((item) => (
            <div
              key={item.name}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
            >
              <div className="flex items-center gap-3">
                <item.icon className="h-5 w-5 text-gray-400" />
                <span className="text-gray-700">{item.name}</span>
              </div>
              <span className="font-medium text-gray-900">{item.count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Lead Scoring */}
      <div className="bg-white rounded-xl border p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Lead Scoring Configuration
        </h2>
        <p className="text-sm text-gray-500 mb-4">
          Customize how leads are scored when synced to Notion
        </p>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-gray-50 rounded-lg">
              <h4 className="font-medium text-gray-900 mb-2">School Fit</h4>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>IB Curriculum: +1.5 points</li>
                <li>IGCSE Curriculum: +1.0 points</li>
                <li>Fees {">"} $5000: +1.0 points</li>
                <li>1:1 Device Access: +1.0 points</li>
              </ul>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <h4 className="font-medium text-gray-900 mb-2">Role Fit</h4>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>Principal/Head: +1.5 points</li>
                <li>Curriculum Head: +1.0 points</li>
                <li>Department Head: +0.5 points</li>
              </ul>
            </div>
          </div>
          <div className="p-4 bg-gray-50 rounded-lg">
            <h4 className="font-medium text-gray-900 mb-2">Engagement</h4>
            <ul className="text-sm text-gray-600 space-y-1">
              <li>Positive reply: +2.0 points</li>
              <li>Neutral reply: +1.0 points</li>
              <li>Link clicked: +0.5 points</li>
              <li>Multiple opens: +0.5 points</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
