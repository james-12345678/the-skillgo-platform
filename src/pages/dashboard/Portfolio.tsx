import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Briefcase, Target, Clock, Mail, Calendar, Search, GraduationCap, Share2, Copy, MessageSquare, Check, Upload, Eye, FileText, X, CheckCircle, Loader2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch, apiUrl, isAuthExpired } from "@/lib/api";
import { ALL_COUNTRIES } from "@/lib/countries";
import { toast } from "@/hooks/use-toast";
import BackButton from "@/components/BackButton";
import { PDFViewer } from "@/components/PDFViewer";

interface Education {
  id: string;
  educationId: string;
  educationLevel: string | number;
  startDate: string;
  endDate: string;
  description: string;
}

interface WorkExperience {
  id: string;
  company: string;
  role: string;
  startDate: string;
  endDate: string;
  description: string;
}

interface EnumOption {
  id: string;
  name: string;
}

const Portfolio = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [showDetailedInfo, setShowDetailedInfo] = useState<number | null>(null);
  const [searchName, setSearchName] = useState("");
  const [searchEducation, setSearchEducation] = useState("");
  const [searchExperience, setSearchExperience] = useState("");
  const [currentTab, setCurrentTab] = useState("projects");

  // Education & Experience State
  const [educations, setEducations] = useState<Education[]>([]);
  const [educationLevels, setEducationLevels] = useState<EnumOption[]>([]);
  const [experiences, setExperiences] = useState<WorkExperience[]>([]);
  const [loadingEdu, setLoadingEdu] = useState(true);
  const [loadingExp, setLoadingExp] = useState(true);

  // Projects State
  const [realProjects, setRealProjects] = useState<any[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  // Share & Feedback State
  const [shareLink, setShareLink] = useState("");
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");
  const [selectedCountry, setSelectedCountry] = useState("");
  const [countries, setCountries] = useState<EnumOption[]>(ALL_COUNTRIES);
  const [copied, setCopied] = useState(false);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [viewingFile, setViewingFile] = useState<{url: string, name: string, type: string, projectId: number} | null>(null);
  const [fileData, setFileData] = useState<ArrayBuffer | null>(null);
  const [fileBlobUrl, setFileBlobUrl] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [debugInfo, setDebugInfo] = useState<any>(null);

  // Load file via fetch as ArrayBuffer (handles authentication/CORS)
  useEffect(() => {
    let isMounted = true;
    let currentBlobUrl: string | null = null;

    if (viewingFile) {
      const loadFile = async () => {
        setIsLoadingFile(true);
        setFileData(null);
        setFileBlobUrl(null);
        const startTime = performance.now();
        try {
          if (!viewingFile.url) {
            console.error("No file URL provided");
            toast({
              title: "Error loading file",
              description: "No file URL available. The document may not have been uploaded.",
              variant: "destructive",
            });
            setViewingFile(null);
            setIsLoadingFile(false);
            return;
          }

          // Normalize the file URL - handle different formats from API
          let fileUrl = viewingFile.url;
          console.log("=== FILE LOADING DEBUG ===");
          console.log("Project ID:", viewingFile.projectId);
          console.log("Original file URL:", fileUrl);
          console.log("Viewing file object:", viewingFile);

          // Detect if this is a PDF early
          const urlExtension = fileUrl.toLowerCase();
          const isPdf = viewingFile.type?.toLowerCase().includes('pdf') || urlExtension.endsWith('.pdf');

          // If URL is a full path or doesn't look like an API endpoint, try to construct proper endpoint
          if (!fileUrl.includes('/api/')) {
            // Try common file endpoint patterns
            const projectId = viewingFile.projectId;
            if (projectId) {
              fileUrl = `/api/projects/${projectId}/file`;
              console.log("Constructed file URL from project ID:", fileUrl);
            }
          }

          // Fetch the file with proper authentication
          console.log("=== ENDPOINT DEBUG ===");
          console.log("Fetching file from:", fileUrl);
          console.log("File type detected:", isPdf ? 'PDF' : 'IMAGE');

          const res = await apiFetch(fileUrl);
          const contentLength = res.headers.get('content-length');
          const contentLengthMB = contentLength ? (parseInt(contentLength) / 1024 / 1024).toFixed(2) : 'unknown';

          console.log("=== RESPONSE DEBUG ===");
          console.log("File fetch response status:", res.status);
          console.log("Response URL (after potential redirects):", res.url);
          console.log("Content size:", contentLengthMB, "MB");
          console.log("Response headers:", {
            contentType: res.headers.get('content-type'),
            contentLength: res.headers.get('content-length'),
            contentDisposition: res.headers.get('content-disposition'),
          });

          // CRITICAL: Check response before processing
          if (!res.ok) {
            console.error("Response not OK:", res.status, res.statusText);
          }

          // If still getting 404, try alternative endpoint
          if (res.status === 404 && viewingFile.projectId) {
            console.log("First attempt got 404, trying alternative endpoint...");
            const altUrl = `/api/projects/${viewingFile.projectId}/file`;
            const altRes = await apiFetch(altUrl);
            console.log("Alternative endpoint status:", altRes.status);
            if (altRes.ok) {
              const arrayBuffer = await altRes.arrayBuffer();
              console.log("File received via alternative endpoint, size:", arrayBuffer.byteLength);

              if (arrayBuffer.byteLength === 0) {
                throw new Error('File is empty');
              }

              if (isMounted) {
                const mimeType = viewingFile.type || altRes.headers.get('content-type') || 'application/octet-stream';

                if (mimeType === 'application/pdf' || mimeType.includes('pdf')) {
                  // For PDFs, use ArrayBuffer directly
                  console.log("✓ PDF detected (alternative endpoint), using ArrayBuffer directly");
                  setFileData(arrayBuffer);
                } else if (mimeType.startsWith('image/')) {
                  // For images, create blob URL
                  const blob = new Blob([arrayBuffer], { type: mimeType });
                  currentBlobUrl = URL.createObjectURL(blob);
                  setFileBlobUrl(currentBlobUrl);
                } else {
                  // For other types, create blob URL
                  const blob = new Blob([arrayBuffer], { type: mimeType });
                  currentBlobUrl = URL.createObjectURL(blob);
                  setFileBlobUrl(currentBlobUrl);
                }
                console.log("File data loaded successfully");
              }
              setIsLoadingFile(false);
              return;
            }
          }

          if (res.ok && isMounted) {
            const arrayBuffer = await res.arrayBuffer();
            const contentType = res.headers.get('content-type');
            console.log("File received, size:", arrayBuffer.byteLength);
            console.log("Response content type:", contentType);

            if (arrayBuffer.byteLength === 0) {
              console.warn("WARNING: File is empty (size 0)");
              toast({
                title: "File is Empty",
                description: "The uploaded file appears to be empty. Please check and re-upload the document.",
                variant: "destructive",
              });
              setViewingFile(null);
              setIsLoadingFile(false);
              return;
            }

            if (isMounted) {
              const mimeType = viewingFile.type || contentType || 'application/octet-stream';

              if (mimeType === 'application/pdf' || mimeType.includes('pdf') || isPdf) {
                // For PDFs, pass the raw ArrayBuffer directly - don't create blob URL
                console.log("✓ PDF detected, using ArrayBuffer directly");
                setFileData(arrayBuffer);
                // Don't set blob URL for PDFs - PDFViewer will use the ArrayBuffer
              } else if (mimeType.startsWith('image/')) {
                // For images, create a blob URL
                console.log("✓ Image detected (JPEG/PNG), creating blob URL");
                const blob = new Blob([arrayBuffer], { type: mimeType });
                currentBlobUrl = URL.createObjectURL(blob);
                setFileBlobUrl(currentBlobUrl);
              } else {
                // For other types, create blob URL
                console.log("✓ File loaded with MIME type:", mimeType);
                const blob = new Blob([arrayBuffer], { type: mimeType });
                currentBlobUrl = URL.createObjectURL(blob);
                setFileBlobUrl(currentBlobUrl);
              }
              console.log("✓ File data loaded successfully");
            }
          } else if (isMounted) {
            console.error("File fetch failed with status:", res.status, "URL attempted:", fileUrl);
            const endTime = performance.now();
            console.log(`File load failed after ${(endTime - startTime).toFixed(2)}ms`);
            toast({
              title: "Error loading file",
              description: `Could not retrieve document from the server. Status: ${res.status}. Please try again or contact support if the problem persists.`,
              variant: "destructive",
            });
            setViewingFile(null);
          }
        } catch (e) {
          if (isMounted) {
            const endTime = performance.now();
            console.error("Error loading file:", e);
            console.log(`File load error after ${(endTime - startTime).toFixed(2)}ms`);
            toast({
              title: "Error loading file",
              description: String(e),
              variant: "destructive",
            });
            setViewingFile(null);
          }
        } finally {
          if (isMounted) {
            const endTime = performance.now();
            console.log(`✓ File loading completed in ${(endTime - startTime).toFixed(2)}ms`);
            setIsLoadingFile(false);
          }
        }
      };
      loadFile();
    }

    return () => {
      isMounted = false;
      if (currentBlobUrl) {
        URL.revokeObjectURL(currentBlobUrl);
      }
    };
  }, [viewingFile]);

  // Auto-expand project based on URL parameters
  useEffect(() => {
    const projectId = searchParams.get("project");
    const expand = searchParams.get("expand");
    const tab = searchParams.get("tab");

    if (tab) {
      setCurrentTab(tab);
    }

    if (projectId && realProjects.length > 0) {
      const id = parseInt(projectId, 10);
      setSelectedProjectId(id);

      // Auto-open file view and report if expand=true is provided
      if (expand === "true" && (!viewingFile || viewingFile.projectId !== id)) {
        const project = realProjects.find(p => p.id === id);
        if (project) {
          const isPdf = project.fileUrl?.toLowerCase().endsWith('.pdf') ||
                        (project.mimeType && project.mimeType.toLowerCase().includes('pdf')) ||
                        (project.storedFileName && project.storedFileName.toLowerCase().endsWith('.pdf'));

          setViewingFile({
            projectId: project.id,
            url: project.fileUrl || project.link,
            name: project.fileName || "Project Document",
            type: project.mimeType || (isPdf ? 'application/pdf' : 'image/jpeg')
          });
          setActiveRightTab("report"); // Default to showing the thought process report
        }
      }
    }
  }, [searchParams, realProjects]);

  // Fetch Education Data - Only when education tab is accessed
  useEffect(() => {
    if (currentTab !== "education") return;

    const fetchEducationData = async () => {
      try {
        setLoadingEdu(true);
        // 1. Fetch Levels
        const levelsRes = await apiFetch("/api/enums/all-enums");
        if (levelsRes.ok) {
          const levelsData = await levelsRes.json();
          let items: any[] = [];
          if (Array.isArray(levelsData)) items = levelsData;
          else if (levelsData?.EducationLevel) items = levelsData.EducationLevel;
          else if (levelsData?.data?.EducationLevel) items = levelsData.data.EducationLevel;

          const transformedLevels = items.map((item: any) => ({
            id: item.key !== undefined ? String(item.key) : String(item.id || item.keyId || ""),
            name: item.value || item.name || item.educationLevelName || "",
          })).filter(item => item.id && item.name);

          // Deduplicate levels by ID
          const uniqueLevels = Array.from(new Map(transformedLevels.map(l => [l.id, l])).values());
          setEducationLevels(uniqueLevels);
        }

        // 2. Fetch Education List
        const listRes = await apiFetch("/api/Users/Education/all-education");
        if (listRes.ok) {
          const data = await listRes.json();
          const items = Array.isArray(data) ? data : data.data || [];

          const fullEducations = await Promise.all(
            items.map(async (item: any) => {
              const eduId = item.id || item.educationId || item.educationLevelId || item.EducationId;
              try {
                const res = await apiFetch(`/api/Users/Education/${eduId}`);
                if (res.ok) {
                  const fullRecord = await res.json();
                  return {
                    ...fullRecord,
                    id: eduId,
                    educationId: eduId,
                    educationLevel: fullRecord.educationLevel ?? fullRecord.EducationLevel,
                    startDate: fullRecord.startDate ?? fullRecord.StartDate,
                    endDate: fullRecord.endDate ?? fullRecord.EndDate,
                    description: fullRecord.description ?? fullRecord.Description,
                  };
                }
                return {
                  ...item,
                  id: eduId,
                  educationId: eduId,
                  educationLevel: item.educationLevel ?? item.EducationLevel,
                  startDate: item.startDate ?? item.StartDate,
                  endDate: item.endDate ?? item.EndDate,
                  description: item.description ?? item.Description,
                };
              } catch {
                return { ...item, id: eduId, educationId: eduId };
              }
            })
          );
          setEducations(fullEducations);
        } else if (isAuthExpired(listRes)) {
          console.log("User session expired (401) while fetching education list");
          toast({
            title: "Session expired",
            description: "Your session has expired. Please log in again to continue.",
            variant: "destructive",
          });
        } else {
          console.error("Failed to fetch education list, status:", listRes.status);
        }
      } catch (error) {
        console.error("Error fetching education:", error);
        toast({
          title: "Unable to load education",
          description: "We're having trouble loading your education history. Please refresh the page or try again later.",
          variant: "destructive",
        });
      } finally {
        setLoadingEdu(false);
      }
    };

    fetchEducationData();
  }, [currentTab]);

  // Fetch Countries for Feedback - Only when feedback tab is accessed
  useEffect(() => {
    if (currentTab !== "feedback") return;

    const fetchCountries = async () => {
      try {
        const res = await apiFetch("/api/enums/all-enums");
        if (res.ok) {
          const apiResponse = await res.json();
          const data = apiResponse.data || apiResponse;
          if (Array.isArray(data.Country)) {
            const transformedCountries = data.Country.map((item: any) => ({
              id: String(item.key),
              name: item.value,
            }));

            // Merge with ALL_COUNTRIES, preferring API data for same names to keep IDs consistent
            setCountries(prev => {
              const countryMap = new Map<string, EnumOption>();

              // Seed with hardcoded list
              ALL_COUNTRIES.forEach(c => countryMap.set(c.name.toLowerCase(), c));

              // Overwrite/Add with API data
              transformedCountries.forEach(apiCountry => {
                if (apiCountry.id && apiCountry.id !== "undefined" && apiCountry.name) {
                  countryMap.set(apiCountry.name.toLowerCase(), apiCountry);
                }
              });

              // Ensure ID uniqueness
              const idMap = new Map<string, EnumOption>();
              Array.from(countryMap.values()).forEach(c => {
                idMap.set(c.id, c);
              });

              return Array.from(idMap.values()).sort((a, b) => a.name.localeCompare(b.name));
            });
          }
        }
      } catch (error) {
        console.error("Error fetching countries:", error);
      }
    };
    fetchCountries();
  }, [currentTab]);

  // Fetch Experience Data - Only when experience tab is accessed
  useEffect(() => {
    if (currentTab !== "experience") return;

    const fetchExperiences = async () => {
      try {
        setLoadingExp(true);
        const res = await apiFetch("/api/Users/WorkExperience/all-work-experiences");
        if (res.ok) {
          const data = await res.json();
          const items = Array.isArray(data) ? data : data.data || [];
          const itemsWithIds = items.map((item: any) => ({
            ...item,
            id: item.id || item.workExperienceId || item.experienceId || item.WorkExperienceId,
            company: item.company || item.Company,
            role: item.role || item.Role,
            startDate: item.startDate || item.StartDate,
            endDate: item.endDate || item.EndDate,
            description: item.description || item.Description,
          }));
          setExperiences(itemsWithIds);
        } else if (isAuthExpired(res)) {
          console.log("User session expired (401) while fetching experiences");
          toast({
            title: "Session expired",
            description: "Your session has expired. Please log in again to continue.",
            variant: "destructive",
          });
        } else {
          console.error("Failed to fetch experiences, status:", res.status);
        }
      } catch (error) {
        console.error("Error fetching experiences:", error);
        toast({
          title: "Unable to load work experience",
          description: "We're having trouble loading your work experience. Please refresh the page or try again later.",
          variant: "destructive",
        });
      } finally {
        setLoadingExp(false);
      }
    };

    fetchExperiences();
  }, [currentTab]);

  // Fetch Projects Data
  const fetchProjects = async (page: number, size: number) => {
    try {
      setLoadingProjects(true);
      const res = await apiFetch(`/api/projects?pageNumber=${page}&pageSize=${size}`);
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data) ? data : (data.items || data.data || []);

        // Detect pagination from backend structure if possible
        if (data.totalCount || data.totalPages) {
          setTotalPages(data.totalPages || 1);
        }

        // If items are fewer than requested size, it's likely the last page
        setHasMore(items.length === size);

        // Map API data to UI structure
        const mappedProjects = items.map((item: any) => {
          const createdDate = item.createdDate || item.CreatedDate || new Date().toISOString();
          const year = new Date(createdDate).getFullYear().toString();

          // Exhaustive property search to handle any backend naming convention
          const findProp = (obj: any, target: string) => {
            if (!obj) return null;
            const targetLower = target.toLowerCase();
            // Try exact match first
            if (obj[target] !== undefined && obj[target] !== null) return obj[target];
            // Try case-insensitive search through all keys
            for (const key of Object.keys(obj)) {
              if (key.toLowerCase() === targetLower) {
                if (obj[key] !== undefined && obj[key] !== null) return obj[key];
              }
            }
            // Check for nested common patterns
            if (obj.project && typeof obj.project === 'object') {
              const nested = findProp(obj.project, target);
              if (nested !== null) return nested;
            }
            if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
              const nested = findProp(obj.data, target);
              if (nested !== null) return nested;
            }
            return null;
          };

          const mime = findProp(item, 'mimeType') || findProp(item, 'contentType') || findProp(item, 'mime_type') || findProp(item, 'content_type') || findProp(item, 'MimeType') || findProp(item, 'ContentType');
          const url = findProp(item, 'fileUrl') || findProp(item, 'imageURL') || findProp(item, 'url') || findProp(item, 'file_url') || findProp(item, 'FileUrl') || findProp(item, 'ImageURL');
          const fileName = findProp(item, 'fileName') || findProp(item, 'originalFileName') || findProp(item, 'originalName') || findProp(item, 'imageFilename') || findProp(item, 'file_name') || findProp(item, 'name_original') || findProp(item, 'FileName') || findProp(item, 'OriginalFileName');
          const name = findProp(item, 'name') || findProp(item, 'projectName') || findProp(item, 'ProjectName') || findProp(item, 'Name');
          const id = findProp(item, 'projectId') || findProp(item, 'ProjectId') || findProp(item, 'id') || findProp(item, 'Id');
          const goal = findProp(item, 'goal') || findProp(item, 'Goal') || findProp(item, 'projectGoal');
          const duration = findProp(item, 'duration') || findProp(item, 'Duration');
          const link = findProp(item, 'link') || findProp(item, 'Link');
          const storedFileName = findProp(item, 'storedFileName') || findProp(item, 'StoredFileName') || findProp(item, 'stored_file_name');
          const thoughtProcess = findProp(item, 'thoughtProcess') || findProp(item, 'ThinkingProcess') || findProp(item, 'thinking_process') || findProp(item, 'thought_process');

          // Fallback for fileName from URL if still missing
          const finalFileName = fileName || (url && !String(url).endsWith('/') && !String(url).endsWith('/file') ? String(url).split('/').pop() : null);

          return {
            id: id || Math.random(),
            name: name || "Untitled Project",
            year: year,
            goal: goal || "Not specified",
            duration: duration || "Not specified",
            link: link,
            imageURL: url,
            fileName: finalFileName,
            storedFileName: storedFileName || fileName,
            mimeType: mime,
            fileUrl: url,
            thoughtProcess: thoughtProcess,
          };
        });

        setRealProjects(mappedProjects);
      }
    } catch (error) {
      console.error("Error fetching projects:", error);
    } finally {
      setLoadingProjects(false);
    }
  };

  // Fetch Projects Data on tab change or page change
  useEffect(() => {
    if (currentTab === "projects") {
      // If searching, fetch more projects to filter from; otherwise use pagination
      const pageToFetch = searchName ? 1 : currentPage;
      const sizeToFetch = searchName ? 100 : pageSize; // Fetch 100 projects when searching
      fetchProjects(pageToFetch, sizeToFetch);
    }
  }, [currentTab, currentPage, pageSize, searchName]);

  // Reset to page 1 when searching
  useEffect(() => {
    if (searchName && currentPage !== 1) {
      setCurrentPage(1);
    }
  }, [searchName]);

  const filteredProjects = useMemo(() => {
    if (!searchName) return realProjects; // No longer slice(0,3) here because server-side pagination is active
    return realProjects.filter(p =>
      p.name?.toLowerCase().includes(searchName.toLowerCase())
    );
  }, [realProjects, searchName]);

  const filteredEducations = useMemo(() => {
    if (!searchEducation) return educations;
    return educations.filter(e =>
      e.description?.toLowerCase().includes(searchEducation.toLowerCase())
    );
  }, [educations, searchEducation]);

  const filteredExperiences = useMemo(() => {
    if (!searchExperience) return experiences;
    return experiences.filter(exp =>
      exp.company?.toLowerCase().includes(searchExperience.toLowerCase()) ||
      exp.role?.toLowerCase().includes(searchExperience.toLowerCase())
    );
  }, [experiences, searchExperience]);

  const selectedProject = filteredProjects.find(p => p.id === selectedProjectId);

  const toggleProject = (projectId: number) => {
    if (selectedProjectId === projectId) {
      setSelectedProjectId(null);
      setShowDetailedInfo(null);
    } else {
      setSelectedProjectId(projectId);
      setShowDetailedInfo(null);
    }
  };

  const toggleDetails = (projectId: number) => {
    setShowDetailedInfo(showDetailedInfo === projectId ? null : projectId);
  };

  const handleGenerateLink = () => {
    const dummyLink = `https://skillgo.app/portfolio/${user?.id || 'demo-user'}`;
    setShareLink(dummyLink);
    toast({
      title: "Link Generated!",
      description: "You can now copy your public portfolio link.",
    });
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareLink);
    setCopied(true);
    toast({
      title: "Copied!",
      description: "Portfolio link copied to clipboard.",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFeedbackSubmit = async () => {
    if (!feedbackText.trim() || !selectedCountry) return;

    setIsSubmittingFeedback(true);
    try {
      const response = await apiFetch("api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: parseInt(selectedCountry, 10),
          message: feedbackText.trim(),
        }),
      });

      if (response.ok) {
        toast({
          title: "Feedback Sent",
          description: "Thank you for helping us improve SkillGo!",
        });
        setFeedbackText("");
        setSelectedCountry("");
        setShowFeedback(false);
      } else {
        throw new Error("Failed to submit feedback");
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to send feedback. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-500 font-poppins overflow-x-hidden">
      <div className="flex items-center gap-4 mb-2 -ml-2">
        <BackButton fallbackPath="/forensic-app" />
      </div>
      <Tabs value={currentTab} onValueChange={setCurrentTab} className="w-full">
        <div className="space-y-2">
          {/* Filter and Project List Area */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-slate-100 pb-4">
            <div className="flex flex-col md:flex-row md:items-center gap-6 w-full">
              <div
                className="flex items-center gap-2 cursor-pointer group shrink-0"
                onClick={() => {
                  setCurrentTab("projects");
                  fetchProjects(currentPage, pageSize);
                }}
              >
                <Briefcase className={`h-6 w-6 transition-colors ${currentTab === "projects" ? "text-logo-gold" : "text-slate-400 group-hover:text-logo-gold"}`} />
                <h2 className={`text-base font-semibold transition-colors font-poppins ${currentTab === "projects" ? "text-slate-900" : "text-slate-500 group-hover:text-slate-900"}`}>
                  My Projects
                </h2>
              </div>

              <div className="flex-1 flex justify-center w-full">
                <TabsList className="bg-slate-50/50 p-1 border border-slate-100 rounded-xl h-auto flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                  <TabsTrigger
                    value="education"
                    className="text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-logo-gold data-[state=active]:shadow-sm rounded-lg transition-all h-10 px-4 w-full sm:w-auto"
                  >
                    Education
                  </TabsTrigger>
                  <TabsTrigger
                    value="experience"
                    className="text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-logo-gold data-[state=active]:shadow-sm rounded-lg transition-all h-10 px-4 w-full sm:w-auto"
                  >
                    Experience
                  </TabsTrigger>
                  <TabsTrigger
                    value="share"
                    className="text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-logo-gold data-[state=active]:shadow-sm rounded-lg transition-all h-10 px-4 w-full sm:w-auto"
                  >
                    Share
                  </TabsTrigger>
                  <TabsTrigger
                    value="feedback"
                    className="text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-logo-gold data-[state=active]:shadow-sm rounded-lg transition-all h-10 px-4 w-full sm:w-auto"
                  >
                    Give Feedback
                  </TabsTrigger>
                </TabsList>
              </div>

              <div className="w-full md:w-48 shrink-0">
                {(currentTab === "projects" || currentTab === "education" || currentTab === "experience") && (
                  <div className="relative animate-in fade-in duration-300">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      type="text"
                      placeholder="Filter by name..."
                      value={
                        currentTab === "projects" ? searchName :
                        currentTab === "education" ? searchEducation :
                        searchExperience
                      }
                      onChange={(e) => {
                        if (currentTab === "projects") setSearchName(e.target.value);
                        else if (currentTab === "education") setSearchEducation(e.target.value);
                        else if (currentTab === "experience") setSearchExperience(e.target.value);
                      }}
                      className="pl-10 text-sm font-semibold"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <TabsContent value="projects" className="mt-0 space-y-0 animate-in fade-in duration-300">
            {loadingProjects ? (
              <div className="flex justify-center py-20">
                <div className="w-8 h-8 border-2 border-logo-gold border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="text-center py-20 bg-slate-50/30 border-2 border-dashed border-slate-100 rounded-3xl mx-auto w-full">
                <Briefcase className="h-10 w-10 text-slate-200 mx-auto mb-4" />
                <h3 className="text-slate-900 font-bold mb-1">No projects found</h3>
                <p className="text-slate-400 text-sm max-w-xs mx-auto">
                  {searchName ? `No projects found matching "${searchName}".` : "Start your journey by adding your first project in the Workbench."}
                </p>
              </div>
            ) : (
              <div className="space-y-0">
                <div className="flex flex-col gap-3 w-full">
                  {filteredProjects.map((project) => (
                    <Card key={project.id} className="border-slate-100 shadow-md hover:shadow-lg transition-all duration-300 bg-white rounded-3xl md:overflow-hidden overflow-visible group">
                      <CardContent className="p-8">
                        <div className="space-y-3">
                          {/* Project Name */}
                          <div className="flex flex-col sm:flex-row sm:gap-4 gap-1 text-center sm:text-left">
                            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide sm:w-24 shrink-0">Name:</span>
                            <h3 className="text-sm font-bold text-slate-900">
                              {project.name || "Untitled Project"}
                            </h3>
                          </div>

                          {/* Duration */}
                          <div className="flex flex-col sm:flex-row sm:gap-4 gap-1 text-center sm:text-left">
                            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide sm:w-24 shrink-0">Duration:</span>
                            <p className="text-sm font-semibold text-slate-800">
                              {project.duration || "Not specified"}
                            </p>
                          </div>

                          {/* Goal */}
                          <div className="flex flex-col sm:flex-row sm:gap-4 gap-1 text-center sm:text-left">
                            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide sm:w-24 shrink-0">Goal:</span>
                            <p className="text-sm font-semibold text-slate-700">
                              {project.goal || "Not specified"}
                            </p>
                          </div>

                          {/* Link */}
                          <div className="flex flex-col sm:flex-row sm:gap-4 gap-1 text-center sm:text-left">
                            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide sm:w-24 shrink-0">Link:</span>
                            <p className="text-sm font-semibold text-slate-400">
                              {project.link || "null"}
                            </p>
                          </div>

                          {/* Asset/Evidence */}
                          {project.fileUrl && (
                            <div className="flex flex-col md:flex-row md:gap-4 gap-3 md:items-center justify-center sm:justify-start">
                              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide md:w-24 shrink-0 text-center sm:text-left">Asset/Evidence:</span>
                              <Button
                                onClick={() => {
                                  if (viewingFile?.projectId === project.id) {
                                    setViewingFile(null);
                                  } else {
                                    console.log("Project data:", {
                                      id: project.id,
                                      fileUrl: project.fileUrl,
                                      fileName: project.fileName,
                                      mimeType: project.mimeType,
                                      storedFileName: project.storedFileName
                                    });

                                    // Determine MIME type based on project data
                                    let mimeType = project.mimeType || "";
                                    if (!mimeType) {
                                      const urlLower = (project.fileUrl || "").toLowerCase();
                                      if (urlLower.endsWith('.pdf')) {
                                        mimeType = 'application/pdf';
                                      } else if (urlLower.match(/\.(jpg|jpeg|png|gif|webp|bmp)$/)) {
                                        mimeType = 'image/jpeg';
                                      }
                                    }

                                    setViewingFile({
                                      projectId: project.id,
                                      url: project.fileUrl || "",
                                      name: project.fileName || "Project Document",
                                      type: mimeType
                                    });
                                  }
                                }}
                                variant="outline"
                                size="sm"
                                className="flex items-center gap-2 h-10 px-4 border-logo-gold/30 bg-logo-gold/5 hover:bg-logo-gold/10 hover:border-logo-gold text-logo-gold font-semibold whitespace-nowrap w-full md:w-auto"
                                title={project.fileUrl}
                              >
                                <Eye className="h-4 w-4" />
                                <span>View Document</span>
                              </Button>
                            </div>
                          )}
                        </div>

                        {/* Inline image preview - Removed as per user request to only load on click */}
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {/* Pagination Controls - Sticky at Bottom */}
                <div className="fixed bottom-0 left-0 right-0 md:relative md:bottom-auto md:left-auto md:right-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-center pt-4 pb-6 md:pb-0 px-4 md:px-0 border-t-2 border-slate-100 w-full bg-white md:bg-transparent z-40 md:z-auto shadow-xl md:shadow-none">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1 || loadingProjects}
                    onClick={() => {
                      setCurrentPage(prev => Math.max(1, prev - 1));
                      setViewingFile(null);
                    }}
                    className="h-10 sm:h-9 px-4 sm:px-4 rounded-lg sm:rounded-xl text-sm sm:text-sm font-bold text-slate-700 hover:text-logo-gold hover:border-logo-gold border-2 w-full sm:w-auto transition-all"
                  >
                    <span className="hidden sm:inline">← Previous</span>
                    <span className="sm:hidden">← Previous</span>
                  </Button>
                  <span className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap text-center">
                    Page {currentPage}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!hasMore || loadingProjects}
                    onClick={() => {
                      setCurrentPage(prev => prev + 1);
                      setViewingFile(null);
                    }}
                    className="h-10 sm:h-9 px-4 sm:px-4 rounded-lg sm:rounded-xl text-sm sm:text-sm font-bold text-slate-700 hover:text-logo-gold hover:border-logo-gold border-2 w-full sm:w-auto transition-all"
                  >
                    <span className="hidden sm:inline">Next →</span>
                    <span className="sm:hidden">Next →</span>
                  </Button>
                </div>
                {/* Spacer for fixed pagination on mobile */}
                <div className="md:hidden h-24"></div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="education" className="mt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {loadingEdu ? (
              <div className="flex justify-center py-12">
                <div className="w-6 h-6 border-2 border-logo-gold border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : filteredEducations.length === 0 ? (
              <p className="text-sm text-slate-400 italic text-center py-8">{searchEducation ? `No education records matching "${searchEducation}".` : "No education records found."}</p>
            ) : (
              <div className="flex justify-center w-full">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full md:w-auto justify-items-center">
                  {filteredEducations.map((edu) => {
                  const levelName = educationLevels.find(l => String(l.id) === String(edu.educationLevel))?.name || "Education Level";
                  return (
                    <Card key={edu.id} className="border-slate-100 shadow-sm hover:border-slate-200 transition-colors w-full sm:w-auto">
                      <CardHeader className="pb-2 pt-4 px-4 flex flex-col items-center sm:items-start text-center sm:text-left">
                        <CardTitle className="text-sm font-semibold text-slate-900">{levelName}</CardTitle>
                        <div className="flex items-center text-sm font-semibold text-logo-gold uppercase tracking-wider mt-1">
                          <Calendar className="h-3 w-3 mr-1" />
                          {new Date(edu.startDate).getFullYear()} — {new Date(edu.endDate).getFullYear()}
                        </div>
                      </CardHeader>
                      <CardContent className="px-4 pb-4">
                        <p className="text-sm text-slate-600 leading-relaxed text-center sm:text-left">{edu.description}</p>
                      </CardContent>
                    </Card>
                  );
                  })}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="experience" className="mt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {loadingExp ? (
              <div className="flex justify-center py-12">
                <div className="w-6 h-6 border-2 border-logo-gold border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : filteredExperiences.length === 0 ? (
              <p className="text-sm text-slate-400 italic text-center py-8">{searchExperience ? `No experience records matching "${searchExperience}".` : "No experience records found."}</p>
            ) : (
              <div className="flex justify-center w-full">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full md:w-auto justify-items-center">
                  {filteredExperiences.map((exp) => (
                  <Card key={exp.id} className="border-slate-100 shadow-sm hover:border-slate-200 transition-colors w-full sm:w-auto">
                    <CardHeader className="pb-2 pt-4 px-4 flex flex-col items-center sm:items-start text-center sm:text-left">
                      <div className="flex flex-col items-center sm:items-start justify-center sm:justify-start">
                        <CardTitle className="text-sm font-semibold text-slate-900 mb-1">{exp.role}</CardTitle>
                        <span className="text-sm font-semibold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full mb-1">
                          {exp.startDate ? new Date(exp.startDate).getFullYear() : ""} — {exp.endDate ? new Date(exp.endDate).getFullYear() : ""}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-logo-gold">{exp.company}</p>
                    </CardHeader>
                    <CardContent className="px-4 pb-4">
                      <p className="text-sm text-slate-600 leading-relaxed text-center sm:text-left">{exp.description}</p>
                    </CardContent>
                  </Card>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="share" className="mt-4 animate-in fade-in slide-in-from-bottom-2 duration-300 w-full">
            <div className="w-full space-y-6">
              <Card className="border-slate-100 shadow-sm overflow-hidden">
                <CardHeader className="text-center pb-2 pt-8">
                  <CardTitle className="text-xl font-bold text-slate-900">Share Your Portfolio</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center p-8 space-y-6">
                  <div className="p-4 bg-slate-50 rounded-full">
                    <Share2 className="h-12 w-12 text-blue-900" />
                  </div>
                  <p className="text-slate-600 text-center max-w-md">
                    Generate a public link to share your verified projects, education, and experience with recruiters and mentors.
                  </p>

                  {!shareLink ? (
                    <Button
                      onClick={handleGenerateLink}
                      className="bg-logo-gold hover:bg-logo-gold/90 px-8 py-6 text-base font-semibold"
                    >
                      Generate Share Link
                    </Button>
                  ) : (
                    <div className="w-full max-w-md space-y-4 animate-in fade-in zoom-in duration-300">
                      <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                        <Input
                          readOnly
                          value={shareLink}
                          className="bg-transparent border-none focus-visible:ring-0 h-8 text-sm text-slate-600 font-medium"
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={handleCopyLink}
                          className="h-8 w-8 p-0 text-slate-900 hover:text-blue-900 hover:bg-blue-900/5"
                        >
                          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        </Button>
                      </div>
                      <p className="text-[10px] text-center text-slate-400 font-medium uppercase tracking-wider">
                        Link is active and ready to share
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="feedback" className="mt-4 animate-in fade-in slide-in-from-bottom-2 duration-300 w-full">
            <div className="w-full space-y-6">
              {/* Feedback Section */}
              <div className="flex flex-col items-center">
                <Card className="w-full border-slate-100 shadow-sm animate-in fade-in slide-in-from-top-4 duration-300">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-blue-900" />
                      We Value Your Feedback
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6 p-6">
                    <div className="space-y-2">
                      <Label htmlFor="country-select">
                        Your Country
                      </Label>
                      <Select value={selectedCountry} onValueChange={setSelectedCountry}>
                        <SelectTrigger id="country-select">
                          <SelectValue placeholder="Select your country" />
                        </SelectTrigger>
                        <SelectContent>
                          {countries.map((country) => (
                            <SelectItem key={country.id} value={country.id}>
                              {country.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="feedback-message">
                        Your Message
                      </Label>
                      <Textarea
                        id="feedback-message"
                        value={feedbackText}
                        onChange={(e) => setFeedbackText(e.target.value)}
                        placeholder="Please provide your feedback here..."
                        className="min-h-[120px] resize-none"
                      />
                    </div>
                    <div className="flex justify-end gap-3 pt-4">
                      <Button
                        variant="ghost"
                        size="lg"
                        onClick={() => setCurrentTab("projects")}
                        disabled={isSubmittingFeedback}
                        className="font-bold"
                      >
                        Cancel
                      </Button>
                      <Button
                        size="lg"
                        onClick={handleFeedbackSubmit}
                        disabled={!feedbackText.trim() || !selectedCountry || isSubmittingFeedback}
                        className="bg-logo-gold hover:bg-logo-gold/90 font-bold px-8"
                      >
                        {isSubmittingFeedback ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Submitting...
                          </>
                        ) : "Submit Feedback"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>
        </div>
      </Tabs>

      {/* Independent Document/Image Viewer - Inline Card */}
      {viewingFile && (
        <div className="mt-8 animate-in fade-in slide-in-from-top-4 duration-300 w-full lg:w-1/2">
          <Card className="border-slate-100 shadow-md bg-white rounded-3xl">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-slate-100">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <FileText className="h-5 w-5 text-blue-900 flex-shrink-0" />
                <span className="text-sm font-black text-slate-900 truncate">
                  {viewingFile.name}
                </span>
                {(viewingFile.type?.includes('pdf') || viewingFile.url?.toLowerCase().endsWith('.pdf')) && (
                  <span className="text-[11px] text-slate-400 ml-auto">
                    ({fileData ? `${(fileData.byteLength / 1024).toFixed(1)}KB` : 'loading...'})
                  </span>
                )}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setViewingFile(null)}
                className="h-9 w-9 p-0 rounded-full hover:bg-slate-100 transition-colors flex-shrink-0 ml-4"
              >
                <X className="h-5 w-5 text-slate-500" />
              </Button>
            </div>

            {/* Content */}
            <CardContent className="p-6 bg-slate-50 h-[60vh] overflow-auto flex flex-col">
              {isLoadingFile && (
                <div className="flex flex-col items-center justify-center h-full">
                  <div className="w-8 h-8 border-3 border-logo-gold border-t-transparent rounded-full animate-spin"></div>
                  <p className="text-slate-500 font-bold text-sm mt-4 animate-pulse">Loading document...</p>
                </div>
              )}

              {!isLoadingFile && viewingFile.type?.includes('pdf') && !fileData && (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <FileText className="h-10 w-10 text-red-300 mx-auto mb-4" />
                    <p className="text-red-600 font-bold text-sm mb-2">Failed to load PDF</p>
                    <p className="text-red-500 text-xs">The PDF file could not be fetched. Please try again.</p>
                  </div>
                </div>
              )}

              {!isLoadingFile && viewingFile.type?.includes('pdf') && fileData && (
                <div className="w-full flex flex-col flex-1">
                  <PDFViewer
                    data={fileData}
                    fileName={viewingFile.name}
                    height="100%"
                  />
                </div>
              )}

              {!isLoadingFile && viewingFile.type?.startsWith('image/') && fileBlobUrl && (
                <div className="flex items-center justify-center h-full">
                  <img
                    src={fileBlobUrl}
                    alt={viewingFile.name}
                    className="max-w-full max-h-full object-contain shadow-md rounded-lg"
                  />
                </div>
              )}

              {!isLoadingFile && !fileData && !fileBlobUrl && (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <FileText className="h-10 w-10 text-slate-200 mx-auto mb-4" />
                    <p className="text-slate-500 font-bold text-sm">Couldn't load file</p>
                    <p className="text-slate-400 text-xs mt-2">No file data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default Portfolio;
