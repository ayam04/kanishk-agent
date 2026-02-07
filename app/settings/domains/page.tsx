"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/hooks/use-toast";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  Check,
  Mail,
  Globe,
  RefreshCw,
  X,
  Settings,
} from "lucide-react";

interface Domain {
  id: string;
  domain: string;
  fromEmail: string;
  fromName: string;
  sentToday: number;
  dailyLimit: number;
  remainingCapacity: number;
  isActive: boolean;
  warmupDays: number;
}

export default function DomainsPage() {
  const [domains, setDomains] = useState<Domain[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [newDomain, setNewDomain] = useState({
    domain: "",
    fromEmail: "",
    fromName: "",
  });

  // SMTP check
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);

  // Fetch domains
  const fetchDomains = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/domains");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch domains");
      }

      setDomains(data.domains || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load domains");
    } finally {
      setLoading(false);
    }
  };

  // Check SMTP configuration
  const checkSmtp = async () => {
    try {
      const response = await fetch("/api/domains/check-smtp");
      const data = await response.json();
      setSmtpConfigured(data.configured);
    } catch {
      setSmtpConfigured(false);
    }
  };

  useEffect(() => {
    fetchDomains();
    checkSmtp();
  }, []);

  // Add domain
  const handleAddDomain = async () => {
    if (!newDomain.domain || !newDomain.fromEmail || !newDomain.fromName) {
      return;
    }

    setIsAdding(true);
    try {
      const response = await fetch("/api/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: newDomain.domain,
          fromEmail: newDomain.fromEmail,
          fromName: newDomain.fromName,
          warmupStartDate: new Date().toISOString(),
          isActive: true,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to add domain");
      }

      setNewDomain({ domain: "", fromEmail: "", fromName: "" });
      setShowAddModal(false);
      await fetchDomains();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add domain");
    } finally {
      setIsAdding(false);
    }
  };

  // Delete domain
  const handleDeleteDomain = async (id: string) => {
    try {
      const response = await fetch(`/api/domains?id=${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to delete domain");
      }

      await fetchDomains();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete domain");
    }
  };

  // Toggle domain active status
  const handleToggleActive = async (domain: Domain) => {
    try {
      const response = await fetch("/api/domains", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: domain.id,
          isActive: !domain.isActive,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to update domain");
      }

      await fetchDomains();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update domain");
    }
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sending Domains</h1>
          <p className="text-gray-500 mt-1">
            Configure email domains for sending cold emails
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={fetchDomains} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button onClick={() => setShowAddModal(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Domain
          </Button>
        </div>
      </div>

      {/* SMTP Warning */}
      {smtpConfigured === false && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-amber-800">SMTP not configured</p>
            <p className="text-sm text-amber-700 mt-1">
              To send emails, add your SMTP credentials to <code className="bg-amber-100 px-1 rounded">.env.local</code>:
            </p>
            <pre className="bg-amber-100 rounded p-2 mt-2 text-sm text-amber-900 whitespace-pre-line">
{`SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your.email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM_NAME=Your Name
SMTP_FROM_EMAIL=your.email@gmail.com`}
            </pre>
            <p className="text-sm text-amber-700 mt-2">
              For Gmail: enable 2-Step Verification, then generate an App Password under Google Account &rarr; Security &rarr; App Passwords.
            </p>
          </div>
        </div>
      )}

      {/* Setup Guide */}
      {domains.length === 0 && !loading && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
          <h3 className="font-semibold text-blue-900 mb-2">Quick Setup Guide (Gmail SMTP)</h3>
          <ol className="list-decimal list-inside text-sm text-blue-800 space-y-2">
            <li>
              <strong>Enable 2-Step Verification</strong> - Go to your Google Account &rarr; Security &rarr; 2-Step Verification
            </li>
            <li>
              <strong>Generate an App Password</strong> - Google Account &rarr; Security &rarr; App Passwords &rarr; create one for &quot;Mail&quot;
            </li>
            <li>
              <strong>Add SMTP credentials</strong> - Put <code className="bg-blue-100 px-1 rounded">SMTP_HOST</code>, <code className="bg-blue-100 px-1 rounded">SMTP_USER</code>, <code className="bg-blue-100 px-1 rounded">SMTP_PASS</code> in your <code className="bg-blue-100 px-1 rounded">.env.local</code>
            </li>
            <li>
              <strong>Add a sending domain below</strong> - Configure the from email and name for send tracking
            </li>
          </ol>
          <p className="text-xs text-blue-600 mt-3">
            Free Gmail: ~500 emails/day | Google Workspace: ~2,000 emails/day
          </p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <span className="text-red-700">{error}</span>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            onClick={() => setError(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* Domains List */}
      <div className="bg-white rounded-xl border shadow-sm">
        {loading ? (
          <div className="p-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto text-gray-400 mb-4" />
            <p className="text-gray-500">Loading domains...</p>
          </div>
        ) : domains.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <Mail className="h-6 w-6 text-gray-400" />
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No sending domains configured
            </h3>
            <p className="text-gray-500 mb-6 max-w-sm mx-auto">
              Add a sending identity to track email volume. Configure SMTP in your .env.local first.
            </p>
            <Button onClick={() => setShowAddModal(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Your First Domain
            </Button>
          </div>
        ) : (
          <div className="divide-y">
            {domains.map((domain) => (
              <div
                key={domain.id}
                className={`p-4 ${!domain.isActive ? "bg-gray-50" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      domain.isActive ? "bg-green-100" : "bg-gray-100"
                    }`}>
                      <Globe className={`h-5 w-5 ${
                        domain.isActive ? "text-green-600" : "text-gray-400"
                      }`} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{domain.domain}</p>
                      <p className="text-sm text-gray-500">
                        {domain.fromName} &lt;{domain.fromEmail}&gt;
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    {/* Stats */}
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">
                        {domain.sentToday} / {domain.dailyLimit}
                      </p>
                      <p className="text-xs text-gray-500">sent today</p>
                    </div>

                    {/* Warmup Progress */}
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">
                        {domain.warmupDays} days
                      </p>
                      <p className="text-xs text-gray-500">warmup</p>
                    </div>

                    {/* Status Toggle */}
                    <button
                      onClick={() => handleToggleActive(domain)}
                      className={`px-3 py-1 rounded-full text-xs font-medium ${
                        domain.isActive
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                      aria-label={domain.isActive ? "Pause domain" : "Activate domain"}
                    >
                      {domain.isActive ? "Active" : "Paused"}
                    </button>

                    {/* Delete */}
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                          aria-label="Delete domain"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete domain?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will permanently remove {domain.domain} and its sending history. This action cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDeleteDomain(domain.id)}>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>

                {/* Capacity Bar */}
                <div className="mt-3 ml-14">
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        domain.remainingCapacity > 0 ? "bg-green-500" : "bg-red-500"
                      }`}
                      style={{
                        width: `${Math.min(100, (domain.sentToday / domain.dailyLimit) * 100)}%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {domain.remainingCapacity} emails remaining today
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Warmup Schedule Info */}
      <div className="mt-6 bg-gray-50 border rounded-lg p-4">
        <h3 className="font-medium text-gray-900 mb-2 flex items-center gap-2">
          <Settings className="h-4 w-4" />
          Warmup Schedule
        </h3>
        <p className="text-sm text-gray-600 mb-3">
          To protect your domain reputation, daily sending limits increase gradually:
        </p>
        <div className="grid grid-cols-5 gap-2 text-center text-sm">
          {[
            { week: "Week 1", limit: 10 },
            { week: "Week 2", limit: 25 },
            { week: "Week 3", limit: 50 },
            { week: "Week 4", limit: 75 },
            { week: "Week 5+", limit: 100 },
          ].map((tier) => (
            <div key={tier.week} className="bg-white rounded p-2 border">
              <p className="text-gray-500 text-xs">{tier.week}</p>
              <p className="font-semibold text-gray-900">{tier.limit}/day</p>
            </div>
          ))}
        </div>
      </div>

      {/* Add Domain Modal */}
      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                <Globe className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <DialogTitle>Add Sending Domain</DialogTitle>
                <DialogDescription>Configure a new email domain</DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Domain Name *
              </label>
              <Input
                value={newDomain.domain}
                onChange={(e) => setNewDomain({ ...newDomain, domain: e.target.value })}
                placeholder="yourdomain.com"
              />
              <p className="text-xs text-gray-500 mt-1">
                e.g. gmail.com or your custom domain
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                From Email *
              </label>
              <Input
                type="email"
                value={newDomain.fromEmail}
                onChange={(e) => setNewDomain({ ...newDomain, fromEmail: e.target.value })}
                placeholder="sales@yourdomain.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                From Name *
              </label>
              <Input
                value={newDomain.fromName}
                onChange={(e) => setNewDomain({ ...newDomain, fromName: e.target.value })}
                placeholder="Jane Smith"
              />
              <p className="text-xs text-gray-500 mt-1">
                The name that appears in the recipient&apos;s inbox
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddDomain}
              disabled={!newDomain.domain || !newDomain.fromEmail || !newDomain.fromName || isAdding}
            >
              {isAdding ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Adding...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Domain
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
