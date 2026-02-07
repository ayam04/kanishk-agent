"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Search,
  Plus,
  Upload,
  Filter,
  MoreHorizontal,
  Check,
  X,
  Loader2,
  RefreshCw,
  Mail,
  AlertCircle,
  Sparkles,
  Database,
  UserPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Trash2,
} from "lucide-react";
import { ImportModal } from "@/components/leads/import-modal";
import { SearchResults, type SearchResult } from "@/components/leads/search-results";
import { useToast } from "@/lib/hooks/use-toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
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

interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  jobTitle: string;
  schoolName: string;
  schoolCountry: string | null;
  curriculum: string[];
  leadScore: number | null;
  status: string;
  createdAt: string;
}

export default function LeadsPage() {
  const { toast } = useToast();

  // Data state
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searchDuration, setSearchDuration] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [leadLimit, setLeadLimit] = useState<number>(10);
  const [duplicatesRemoved, setDuplicatesRemoved] = useState<number>(0);
  const [searchElapsed, setSearchElapsed] = useState<number>(0);

  // Import modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAddLeadModal, setShowAddLeadModal] = useState(false);
  const [showImportDropdown, setShowImportDropdown] = useState(false);

  // Manual add state
  const [manualLead, setManualLead] = useState({
    firstName: "",
    lastName: "",
    email: "",
    jobTitle: "",
    schoolName: "",
    schoolCountry: "",
    schoolWebsite: "",
  });
  const [isAddingLead, setIsAddingLead] = useState(false);

  // CRM Import state
  const [isImportingCRM, setIsImportingCRM] = useState(false);
  const [crmImportStatus, setCrmImportStatus] = useState<string | null>(null);

  // Selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Filter state
  const [statusFilter, setStatusFilter] = useState<string | null>(null);

  // Fetch leads on mount
  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const url = statusFilter
        ? `/api/leads?status=${statusFilter}`
        : "/api/leads";
      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to fetch leads");
      const data = await response.json();
      setLeads(data.leads || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leads");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  // AI Search with progress timer
  const handleSearch = async () => {
    if (!searchQuery.trim() || searchQuery.length < 10) {
      setSearchError("Please enter a more detailed search query (at least 10 characters)");
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    setSearchElapsed(0);
    setDuplicatesRemoved(0);

    // Start elapsed time counter
    const startTime = Date.now();
    const intervalId = setInterval(() => {
      setSearchElapsed(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    try {
      const response = await fetch("/api/leads/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery, limit: leadLimit }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Search failed");
      }

      setSearchResults(data.leads || []);
      setSearchDuration(data.duration || "");
      setDuplicatesRemoved(data.duplicatesRemoved || 0);
      setShowSearchResults(true);

    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Search failed");
    } finally {
      clearInterval(intervalId);
      setIsSearching(false);
    }
  };

  // Import from search results
  const handleImportFromSearch = async (selectedLeads: SearchResult[]) => {
    const response = await fetch("/api/leads/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leads: selectedLeads.map((lead) => ({
          firstName: lead.firstName,
          lastName: lead.lastName,
          email: lead.email,
          phone: lead.phone,
          jobTitle: lead.jobTitle,
          schoolName: lead.schoolName,
          schoolWebsite: lead.schoolWebsite,
          schoolCountry: lead.schoolCountry,
          schoolRegion: lead.schoolRegion,
          researchSummary: lead.researchSummary,
          leadScore: lead.leadScore,
        })),
        source: "search",
      }),
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || "Import failed");
    }

    // Refresh leads list
    await fetchLeads();
  };

  // Import from CRM (Notion)
  const handleImportFromCRM = async () => {
    setIsImportingCRM(true);
    setCrmImportStatus("Connecting to Notion CRM...");
    setShowImportDropdown(false);

    try {
      const response = await fetch("/api/notion/import-leads", {
        method: "POST",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "CRM import failed");
      }

      setCrmImportStatus(`Successfully imported ${data.imported} leads from Notion CRM`);
      await fetchLeads();

      // Clear status after a few seconds
      setTimeout(() => setCrmImportStatus(null), 5000);
    } catch (err) {
      setCrmImportStatus(`Error: ${err instanceof Error ? err.message : "CRM import failed"}`);
      setTimeout(() => setCrmImportStatus(null), 5000);
    } finally {
      setIsImportingCRM(false);
    }
  };

  // Manually add lead
  const handleAddLead = async () => {
    if (!manualLead.firstName || !manualLead.email) {
      return;
    }

    setIsAddingLead(true);
    try {
      const response = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leads: [manualLead],
          source: "manual",
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to add lead");
      }

      setManualLead({
        firstName: "",
        lastName: "",
        email: "",
        jobTitle: "",
        schoolName: "",
        schoolCountry: "",
        schoolWebsite: "",
      });
      setShowAddLeadModal(false);
      await fetchLeads();
      toast({ title: "Lead added successfully" });
    } catch (err) {
      toast({
        title: "Failed to add lead",
        description: err instanceof Error ? err.message : "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsAddingLead(false);
    }
  };

  // Selection handlers
  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Pagination
  const totalPages = Math.max(1, Math.ceil(leads.length / pageSize));
  const paginatedLeads = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return leads.slice(start, start + pageSize);
  }, [leads, currentPage, pageSize]);

  // Reset to page 1 when leads change
  useEffect(() => {
    setCurrentPage(1);
  }, [leads.length, statusFilter]);

  const toggleSelectAll = () => {
    const pageIds = paginatedLeads.map((l) => l.id);
    const allPageSelected = pageIds.every((id) => selectedIds.has(id));
    if (allPageSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageIds.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<string | null>(null);

  // Bulk actions
  const handleApproveSelected = async () => {
    if (selectedIds.size === 0) return;

    try {
      const response = await fetch("/api/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: Array.from(selectedIds),
          updates: { status: "approved" },
        }),
      });

      if (!response.ok) throw new Error("Failed to approve leads");

      await fetchLeads();
      setSelectedIds(new Set());
      toast({ title: `${selectedIds.size} lead(s) approved` });
    } catch (err) {
      toast({
        title: "Failed to approve leads",
        description: err instanceof Error ? err.message : "Please try again",
        variant: "destructive",
      });
    }
  };

  // Generate emails for selected leads
  const handleGenerateEmails = async () => {
    if (selectedIds.size === 0) return;

    setIsGenerating(true);
    setGenerationProgress(`Generating emails for ${selectedIds.size} leads...`);

    try {
      const response = await fetch("/api/sequences/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadIds: Array.from(selectedIds),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to generate emails");
      }

      setGenerationProgress(data.message);
      await fetchLeads();
      setSelectedIds(new Set());

      // Clear progress after a few seconds
      setTimeout(() => setGenerationProgress(null), 5000);
    } catch (err) {
      toast({
        title: "Email generation failed",
        description: err instanceof Error ? err.message : "Please try again",
        variant: "destructive",
      });
      setGenerationProgress(null);
    } finally {
      setIsGenerating(false);
    }
  };

  // Delete state
  const [isDeleting, setIsDeleting] = useState(false);

  // Bulk delete leads
  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;

    setIsDeleting(true);
    try {
      const response = await fetch("/api/leads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });

      if (!response.ok) throw new Error("Failed to delete leads");

      const data = await response.json();
      await fetchLeads();
      setSelectedIds(new Set());
      toast({ title: `${data.deletedCount} lead(s) deleted` });
    } catch (err) {
      toast({
        title: "Failed to delete leads",
        description: err instanceof Error ? err.message : "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Delete a single lead
  const handleDeleteLead = async (id: string) => {
    try {
      const response = await fetch("/api/leads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [id] }),
      });

      if (!response.ok) throw new Error("Failed to delete lead");

      await fetchLeads();
      toast({ title: "Lead deleted" });
    } catch (err) {
      toast({
        title: "Failed to delete lead",
        variant: "destructive",
      });
    }
  };

  // Status colors
  const statusColors: Record<string, string> = {
    new: "bg-gray-100 text-gray-700",
    approved: "bg-blue-50 text-blue-700",
    researching: "bg-purple-50 text-purple-700",
    emails_generated: "bg-indigo-50 text-indigo-700",
    emailing: "bg-green-50 text-green-700",
    replied: "bg-peach-50 text-peach-700",
    meeting_booked: "bg-amber-50 text-amber-700",
    won: "bg-emerald-50 text-emerald-700",
    lost: "bg-red-50 text-red-700",
  };

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Leads</h1>
          <p className="text-gray-500 mt-1">
            Source, verify, and manage your prospects
          </p>
        </div>
        <div className="flex gap-3">
          {/* Import Dropdown */}
          <div className="relative">
            <Button
              variant="outline"
              onClick={() => setShowImportDropdown(!showImportDropdown)}
              className="flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Leads
              <ChevronDown className="h-4 w-4" />
            </Button>

            {showImportDropdown && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setShowImportDropdown(false)}
                />
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg border shadow-lg z-20">
                  <div className="py-1">
                    <button
                      onClick={handleImportFromCRM}
                      disabled={isImportingCRM}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-3"
                    >
                      <Database className="h-4 w-4 text-blue-600" />
                      <div>
                        <p className="font-medium">Import from CRM</p>
                        <p className="text-xs text-gray-500">Sync from Notion</p>
                      </div>
                    </button>
                    <button
                      onClick={() => {
                        setShowImportModal(true);
                        setShowImportDropdown(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-3"
                    >
                      <Upload className="h-4 w-4 text-green-600" />
                      <div>
                        <p className="font-medium">Upload CSV</p>
                        <p className="text-xs text-gray-500">Import from file</p>
                      </div>
                    </button>
                    <button
                      onClick={() => {
                        setShowAddLeadModal(true);
                        setShowImportDropdown(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-3"
                    >
                      <UserPlus className="h-4 w-4 text-purple-600" />
                      <div>
                        <p className="font-medium">Add Manually</p>
                        <p className="text-xs text-gray-500">Enter lead details</p>
                      </div>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <Button variant="outline" onClick={fetchLeads} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* CRM Import Status */}
      {crmImportStatus && (
        <div className={`border rounded-lg p-4 mb-4 flex items-center gap-3 ${
          crmImportStatus.startsWith("Error")
            ? "bg-red-50 border-red-200"
            : crmImportStatus.startsWith("Successfully")
            ? "bg-green-50 border-green-200"
            : "bg-blue-50 border-blue-200"
        }`}>
          {isImportingCRM ? (
            <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />
          ) : crmImportStatus.startsWith("Error") ? (
            <AlertCircle className="h-5 w-5 text-red-500" />
          ) : (
            <Check className="h-5 w-5 text-green-500" />
          )}
          <span className={
            crmImportStatus.startsWith("Error")
              ? "text-red-700"
              : crmImportStatus.startsWith("Successfully")
              ? "text-green-700"
              : "text-blue-700"
          }>
            {crmImportStatus}
          </span>
        </div>
      )}

      {/* AI Lead Search */}
      <div className="bg-white rounded-xl border p-6 shadow-sm mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="h-5 w-5 text-peach-500" />
          <h2 className="text-lg font-semibold text-gray-900">AI Lead Search</h2>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          Describe your ideal prospects using natural language. For example:
          &quot;Decision makers at IB schools in South East Asia where each student has
          device access, fees greater than $2000 USD per year&quot;
        </p>
        <div className="flex gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Describe your target prospects..."
              className="pl-10"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isSearching) {
                  handleSearch();
                }
              }}
            />
          </div>
          {/* Lead count selector */}
          <select
            value={leadLimit}
            onChange={(e) => setLeadLimit(Number(e.target.value))}
            className="px-3 py-2 border rounded-lg text-sm bg-white"
            disabled={isSearching}
          >
            <option value={5}>5 leads</option>
            <option value={10}>10 leads</option>
            <option value={20}>20 leads</option>
            <option value={50}>50 leads</option>
            <option value={100}>100 leads</option>
          </select>
          <Button
            onClick={handleSearch}
            disabled={!searchQuery.trim() || isSearching}
          >
            {isSearching ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Searching... {searchElapsed}s
              </>
            ) : (
              <>
                <Search className="h-4 w-4 mr-2" />
                Search
              </>
            )}
          </Button>
        </div>
        {isSearching && (
          <div className="mt-3 text-sm text-gray-500">
            🔍 Searching for leads... This can take 1-3 minutes. Please wait.
          </div>
        )}
        {searchError && (
          <div className="flex items-center gap-2 mt-3 text-red-600 text-sm">
            <AlertCircle className="h-4 w-4" />
            {searchError}
          </div>
        )}
        {duplicatesRemoved > 0 && !isSearching && (
          <div className="flex items-center gap-2 mt-3 text-amber-600 text-sm">
            <AlertCircle className="h-4 w-4" />
            {duplicatesRemoved} duplicate(s) removed (already in your database or email history)
          </div>
        )}
      </div>

      {/* Filters & Actions */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm">
            <Filter className="h-4 w-4 mr-2" />
            Filters
          </Button>
          <span className="text-sm text-gray-500">
            {leads.length} leads
            {selectedIds.size > 0 && ` (${selectedIds.size} selected)`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={selectedIds.size === 0}
            onClick={handleApproveSelected}
          >
            <Check className="h-4 w-4 mr-2" />
            Approve Selected
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={selectedIds.size === 0 || isGenerating}
            onClick={handleGenerateEmails}
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Mail className="h-4 w-4 mr-2" />
                Generate Emails
              </>
            )}
          </Button>
          {selectedIds.size > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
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
                  <AlertDialogTitle>Delete {selectedIds.size} lead(s)?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete the selected leads and all their associated data (email sequences, messages, meetings). This action cannot be undone.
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
        </div>
      </div>

      {/* Generation Progress */}
      {generationProgress && (
        <div className={`border rounded-lg p-4 mb-4 flex items-center gap-3 ${
          generationProgress.startsWith("Error")
            ? "bg-red-50 border-red-200"
            : "bg-blue-50 border-blue-200"
        }`}>
          {isGenerating ? (
            <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />
          ) : generationProgress.startsWith("Error") ? (
            <AlertCircle className="h-5 w-5 text-red-500" />
          ) : (
            <Check className="h-5 w-5 text-green-500" />
          )}
          <span className={generationProgress.startsWith("Error") ? "text-red-700" : "text-blue-700"}>
            {generationProgress}
          </span>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <span className="text-red-700">{error}</span>
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={fetchLeads}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Leads Table */}
      <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto text-gray-400 mb-4" />
            <p className="text-gray-500">Loading leads...</p>
          </div>
        ) : leads.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <Search className="h-6 w-6 text-gray-400" />
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No leads yet
            </h3>
            <p className="text-gray-500 mb-6 max-w-sm mx-auto">
              Use the AI search above to find prospects, import from your CRM, upload a CSV, or add leads manually.
            </p>
            <div className="flex justify-center gap-3 flex-wrap">
              <Button variant="outline" onClick={handleImportFromCRM}>
                <Database className="h-4 w-4 mr-2" />
                Import from CRM
              </Button>
              <Button variant="outline" onClick={() => setShowImportModal(true)}>
                <Upload className="h-4 w-4 mr-2" />
                Upload CSV
              </Button>
              <Button variant="outline" onClick={() => setShowAddLeadModal(true)}>
                <UserPlus className="h-4 w-4 mr-2" />
                Add Manually
              </Button>
              <Button onClick={() => document.querySelector("input")?.focus()}>
                <Search className="h-4 w-4 mr-2" />
                Search Leads
              </Button>
            </div>
          </div>
        ) : (
          <>
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    className="rounded border-gray-300"
                    aria-label="Select all leads on this page"
                    checked={paginatedLeads.length > 0 && paginatedLeads.every((l) => selectedIds.has(l.id))}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  School
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Role
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Curriculum
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Score
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {paginatedLeads.map((lead) => (
                <tr key={lead.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      className="rounded border-gray-300"
                      aria-label={`Select ${lead.firstName} ${lead.lastName}`}
                      checked={selectedIds.has(lead.id)}
                      onChange={() => toggleSelection(lead.id)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium text-gray-900">
                        {lead.firstName} {lead.lastName}
                      </p>
                      <p className="text-sm text-gray-500 flex items-center gap-1">
                        {lead.email.includes("@placeholder") ? (
                          <span className="text-yellow-600 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" />
                            No email
                          </span>
                        ) : (
                          <span className="truncate max-w-[200px] inline-block align-bottom" title={lead.email}>
                            {lead.email}
                            {lead.emailVerified && (
                              <Check className="h-3 w-3 text-green-500" />
                            )}
                          </span>
                        )}
                      </p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="text-sm text-gray-900 truncate max-w-[180px]" title={lead.schoolName}>{lead.schoolName}</p>
                      {lead.schoolCountry && (
                        <p className="text-xs text-gray-500">{lead.schoolCountry}</p>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500 truncate max-w-[150px]" title={lead.jobTitle}>
                    {lead.jobTitle}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1 flex-wrap">
                      {lead.curriculum?.slice(0, 2).map((c: string) => (
                        <span
                          key={c}
                          className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded-full"
                        >
                          {c}
                        </span>
                      ))}
                      {lead.curriculum?.length > 2 && (
                        <span className="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded-full">
                          +{lead.curriculum.length - 2}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {lead.leadScore ? (
                      <span className="font-medium text-gray-900">
                        {lead.leadScore}/10
                      </span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-1 text-xs font-medium rounded-full ${
                        statusColors[lead.status] || statusColors.new
                      }`}
                    >
                      {lead.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label="Approve lead"
                            onClick={async () => {
                              try {
                                const res = await fetch("/api/leads", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    ids: [lead.id],
                                    updates: { status: "approved" },
                                  }),
                                });
                                if (!res.ok) throw new Error("Failed to approve");
                                await fetchLeads();
                                toast({ title: "Lead approved" });
                              } catch {
                                toast({ title: "Failed to approve lead", variant: "destructive" });
                              }
                            }}
                          >
                            <Check className="h-4 w-4 text-green-600" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Approve</TooltipContent>
                      </Tooltip>
                      <AlertDialog>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Reject lead">
                                <X className="h-4 w-4 text-red-600" />
                              </Button>
                            </AlertDialogTrigger>
                          </TooltipTrigger>
                          <TooltipContent>Reject</TooltipContent>
                        </Tooltip>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Reject lead?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will mark {lead.firstName} {lead.lastName} as rejected. You can change the status later.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-red-600 hover:bg-red-700"
                              onClick={async () => {
                                try {
                                  await fetch("/api/leads", {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      ids: [lead.id],
                                      updates: { status: "lost" },
                                    }),
                                  });
                                  await fetchLeads();
                                  toast({ title: "Lead rejected" });
                                } catch {
                                  toast({ title: "Failed to reject lead", variant: "destructive" });
                                }
                              }}
                            >
                              Reject
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                      <AlertDialog>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Delete lead">
                                <Trash2 className="h-4 w-4 text-red-600" />
                              </Button>
                            </AlertDialogTrigger>
                          </TooltipTrigger>
                          <TooltipContent>Delete</TooltipContent>
                        </Tooltip>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete lead?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will permanently delete {lead.firstName} {lead.lastName} and all associated data (sequences, messages, meetings). This cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-red-600 hover:bg-red-700"
                              onClick={() => handleDeleteLead(lead.id)}
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination Controls */}
          <div className="flex items-center justify-between px-4 py-3 border-t bg-gray-50">
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="border rounded px-2 py-1 text-sm bg-white"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span className="ml-2">
                {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, leads.length)} of {leads.length}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => p - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm text-gray-600 px-2">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => p + 1)}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
        )}
      </div>

      {/* Import Modal (CSV) */}
      <ImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImportComplete={(count) => {
          fetchLeads();
        }}
      />

      {/* Search Results Modal */}
      <SearchResults
        results={searchResults}
        query={searchQuery}
        duration={searchDuration}
        open={showSearchResults}
        onClose={() => setShowSearchResults(false)}
        onImport={handleImportFromSearch}
      />

      {/* Add Lead Manually Modal */}
      <Dialog open={showAddLeadModal} onOpenChange={setShowAddLeadModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center">
                <UserPlus className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <DialogTitle>Add Lead Manually</DialogTitle>
                <DialogDescription>Enter the lead&apos;s details</DialogDescription>
              </div>
            </div>
          </DialogHeader>

            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    First Name *
                  </label>
                  <Input
                    value={manualLead.firstName}
                    onChange={(e) => setManualLead({ ...manualLead, firstName: e.target.value })}
                    placeholder="John"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Last Name
                  </label>
                  <Input
                    value={manualLead.lastName}
                    onChange={(e) => setManualLead({ ...manualLead, lastName: e.target.value })}
                    placeholder="Smith"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email *
                </label>
                <Input
                  type="email"
                  value={manualLead.email}
                  onChange={(e) => setManualLead({ ...manualLead, email: e.target.value })}
                  placeholder="john@school.edu"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Job Title
                </label>
                <Input
                  value={manualLead.jobTitle}
                  onChange={(e) => setManualLead({ ...manualLead, jobTitle: e.target.value })}
                  placeholder="Head of School"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  School Name
                </label>
                <Input
                  value={manualLead.schoolName}
                  onChange={(e) => setManualLead({ ...manualLead, schoolName: e.target.value })}
                  placeholder="International Academy"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Country
                  </label>
                  <Input
                    value={manualLead.schoolCountry}
                    onChange={(e) => setManualLead({ ...manualLead, schoolCountry: e.target.value })}
                    placeholder="Singapore"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    School Website
                  </label>
                  <Input
                    value={manualLead.schoolWebsite}
                    onChange={(e) => setManualLead({ ...manualLead, schoolWebsite: e.target.value })}
                    placeholder="https://school.edu"
                  />
                </div>
              </div>
            </div>

          <DialogFooter>
              <Button variant="outline" onClick={() => setShowAddLeadModal(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleAddLead}
                disabled={!manualLead.firstName || !manualLead.email || isAddingLead}
              >
                {isAddingLead ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Adding...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4 mr-2" />
                    Add Lead
                  </>
                )}
              </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
