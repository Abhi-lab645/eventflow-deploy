"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  ArrowLeft,
  Loader2,
  Save,
  AlertCircle,
  Archive,
} from "lucide-react";
import { venuesClient } from "@/lib/venues/client";
import type { VenueDetailDto, VenueType } from "@eventflow/shared";

export default function EditVenuePage({ params }: { params: Promise<{ venueId: string }> }) {
  const resolvedParams = use(params);
  const router = useRouter();

  const [venue, setVenue] = useState<VenueDetailDto | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [venueType, setVenueType] = useState<VenueType>("AUDITORIUM");
  const [building, setBuilding] = useState("");
  const [floor, setFloor] = useState("");
  const [capacity, setCapacity] = useState<number>(100);
  const [isBookable, setIsBookable] = useState(true);

  // Facilities
  const [wifi, setWifi] = useState(false);
  const [projector, setProjector] = useState(false);
  const [soundSystem, setSoundSystem] = useState(false);
  const [ac, setAc] = useState(false);
  const [wheelchair, setWheelchair] = useState(false);
  const [videoConf, setVideoConf] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    venuesClient.getVenue(resolvedParams.venueId)
      .then((res) => {
        const v = res.venue;
        setVenue(v);
        setName(v.name);
        setCode(v.code);
        setVenueType(v.venueType);
        setBuilding(v.building || "");
        setFloor(v.floor || "");
        setCapacity(v.capacity);
        setIsBookable(v.isBookable);

        const f = v.facilities || {};
        setWifi(Boolean(f.wifi));
        setProjector(Boolean(f.projector || f.av_system));
        setSoundSystem(Boolean(f.sound_system || f.audio));
        setAc(Boolean(f.ac || f.air_conditioning));
        setWheelchair(Boolean(f.wheelchair_accessible));
        setVideoConf(Boolean(f.video_conferencing));
      })
      .catch((err) => {
        setError(err?.message || "Failed to load venue for editing.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [resolvedParams.venueId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter the venue name.");
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const facilities = {
        ...(venue?.facilities || {}),
        wifi,
        projector,
        sound_system: soundSystem,
        ac,
        wheelchair_accessible: wheelchair,
        video_conferencing: videoConf,
      };

      await venuesClient.updateVenue(resolvedParams.venueId, {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        venueType,
        building: building.trim() || null,
        floor: floor.trim() || null,
        capacity: Number(capacity),
        facilities,
        isBookable,
      });

      router.push(`/venues/${resolvedParams.venueId}`);
    } catch (err: any) {
      setError(err?.message || "Failed to update venue specifications.");
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!window.confirm("Are you sure you want to archive this venue? This action prevents future reservations.")) {
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await venuesClient.archiveVenue(resolvedParams.venueId);
      router.push("/venues");
    } catch (err: any) {
      setError(err?.message || "Failed to archive venue.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] py-12 px-4 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#176B63] border-t-transparent animate-spin" />
          <p className="text-xs text-[#627080]">Loading venue data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-[#627080]">
          <Link href="/venues" className="hover:text-[#176B63] transition-colors">
            Venues Catalog
          </Link>
          <span>/</span>
          <Link href={`/venues/${resolvedParams.venueId}`} className="hover:text-[#176B63] transition-colors">
            {venue?.name || "Venue"}
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#202A35]">Edit Specifications</span>
        </div>

        {/* Header */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#E6F4F6] text-[#238A91]">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#202A35]">Edit Venue Specifications</h1>
              <p className="text-xs text-[#627080] mt-0.5">
                Update capacity, facilities, and bookability for {venue?.name}.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleArchive}
              disabled={saving}
              className="px-3 py-1.5 rounded-xl border border-[#FAD2CF] text-xs font-semibold text-[#C5221F] hover:bg-[#FCE8E6] transition-colors flex items-center gap-1.5"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archive Space</span>
            </button>
            <Link
              href={`/venues/${resolvedParams.venueId}`}
              className="px-3 py-1.5 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#627080] hover:text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
            >
              Cancel
            </Link>
          </div>
        </div>

        {/* Form Card */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-venue-name" className="block text-xs font-semibold text-[#202A35] mb-1">
                Venue Name <span className="text-[#C5221F]">*</span>
              </label>
              <input
                id="edit-venue-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                required
              />
            </div>

            <div>
              <label htmlFor="edit-venue-code" className="block text-xs font-semibold text-[#202A35] mb-1">
                Venue Code <span className="text-[#C5221F]">*</span>
              </label>
              <input
                id="edit-venue-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] uppercase focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-venue-type" className="block text-xs font-semibold text-[#202A35] mb-1">
                Space Type <span className="text-[#C5221F]">*</span>
              </label>
              <select
                id="edit-venue-type"
                value={venueType}
                onChange={(e) => setVenueType(e.target.value as VenueType)}
                className="w-full text-sm rounded-xl border border-[#E2E7EB] bg-white px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                required
              >
                <option value="AUDITORIUM">Auditorium</option>
                <option value="SEMINAR_HALL">Seminar Hall</option>
                <option value="LAB">Laboratory / Computing Lab</option>
                <option value="CLASSROOM">Classroom / Lecture Hall</option>
                <option value="OPEN_GROUND">Open Grounds & Amphitheater</option>
                <option value="SPORTS_COMPLEX">Sports Complex</option>
                <option value="MEETING_ROOM">Meeting Room</option>
                <option value="OTHER">Other Space</option>
              </select>
            </div>

            <div>
              <label htmlFor="edit-venue-capacity" className="block text-xs font-semibold text-[#202A35] mb-1">
                Max Capacity (Seats) <span className="text-[#C5221F]">*</span>
              </label>
              <input
                id="edit-venue-capacity"
                type="number"
                min={1}
                max={50000}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-venue-building" className="block text-xs font-semibold text-[#202A35] mb-1">
                Building Complex
              </label>
              <input
                id="edit-venue-building"
                type="text"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
              />
            </div>

            <div>
              <label htmlFor="edit-venue-floor" className="block text-xs font-semibold text-[#202A35] mb-1">
                Floor
              </label>
              <input
                id="edit-venue-floor"
                type="text"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
              />
            </div>
          </div>

          {/* Facilities Checkboxes */}
          <div>
            <span className="block text-xs font-semibold text-[#202A35] mb-2">
              Equipped Facilities & Amenities
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E2E7EB] bg-[#F6F8F9] hover:bg-white text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={wifi}
                  onChange={(e) => setWifi(e.target.checked)}
                  className="rounded border-[#E2E7EB] text-[#176B63] focus:ring-[#176B63]"
                />
                <span className="font-medium text-[#202A35]">Campus Wi-Fi</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E2E7EB] bg-[#F6F8F9] hover:bg-white text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={projector}
                  onChange={(e) => setProjector(e.target.checked)}
                  className="rounded border-[#E2E7EB] text-[#176B63] focus:ring-[#176B63]"
                />
                <span className="font-medium text-[#202A35]">AV & Projector</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E2E7EB] bg-[#F6F8F9] hover:bg-white text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={soundSystem}
                  onChange={(e) => setSoundSystem(e.target.checked)}
                  className="rounded border-[#E2E7EB] text-[#176B63] focus:ring-[#176B63]"
                />
                <span className="font-medium text-[#202A35]">Sound & PA</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E2E7EB] bg-[#F6F8F9] hover:bg-white text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={ac}
                  onChange={(e) => setAc(e.target.checked)}
                  className="rounded border-[#E2E7EB] text-[#176B63] focus:ring-[#176B63]"
                />
                <span className="font-medium text-[#202A35]">Air Conditioning</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E2E7EB] bg-[#F6F8F9] hover:bg-white text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={wheelchair}
                  onChange={(e) => setWheelchair(e.target.checked)}
                  className="rounded border-[#E2E7EB] text-[#176B63] focus:ring-[#176B63]"
                />
                <span className="font-medium text-[#202A35]">Wheelchair Ramp</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-[#E2E7EB] bg-[#F6F8F9] hover:bg-white text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoConf}
                  onChange={(e) => setVideoConf(e.target.checked)}
                  className="rounded border-[#E2E7EB] text-[#176B63] focus:ring-[#176B63]"
                />
                <span className="font-medium text-[#202A35]">Video Conf. Hybrid</span>
              </label>
            </div>
          </div>

          <div className="pt-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isBookable}
                onChange={(e) => setIsBookable(e.target.checked)}
                className="rounded border-[#E2E7EB] text-[#176B63] focus:ring-[#176B63]"
              />
              <span className="font-semibold text-[#202A35]">
                Enable immediate reservation availability (Space is Bookable)
              </span>
            </label>
          </div>

          {error && (
            <div className="text-xs text-[#C5221F] bg-[#FCE8E6] p-3 rounded-xl border border-[#FAD2CF] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#F0F3F5]">
            <Link
              href={`/venues/${resolvedParams.venueId}`}
              className="px-4 py-2 text-xs font-medium text-[#627080] hover:text-[#202A35] transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#176B63] hover:bg-[#12574F] text-white shadow-xs transition-colors flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <Save className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
