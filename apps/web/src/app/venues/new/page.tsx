"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  ArrowLeft,
  Loader2,
  Save,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { venuesClient } from "@/lib/venues/client";
import { eventsClient } from "@/lib/events/client";
import { useAuth } from "@/hooks/useAuth";
import type { VenueType } from "@eventflow/shared";

export default function NewVenuePage() {
  const router = useRouter();
  const { principal } = useAuth();

  const [campuses, setCampuses] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCampusId, setSelectedCampusId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [venueType, setVenueType] = useState<VenueType>("AUDITORIUM");
  const [building, setBuilding] = useState("");
  const [floor, setFloor] = useState("");
  const [capacity, setCapacity] = useState<number>(100);
  const [isBookable, setIsBookable] = useState(true);

  // Facilities
  const [wifi, setWifi] = useState(true);
  const [projector, setProjector] = useState(true);
  const [soundSystem, setSoundSystem] = useState(true);
  const [ac, setAc] = useState(true);
  const [wheelchair, setWheelchair] = useState(true);
  const [videoConf, setVideoConf] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load university campuses from authenticated reference-data endpoint
  useEffect(() => {
    eventsClient
      .getMetadata()
      .then((meta) => {
        const items = meta.campuses || [];
        setCampuses(items);
        if (items.length > 0 && items[0]) setSelectedCampusId(items[0].id);
      })
      .catch(() => {
        venuesClient.listVenues({ limit: 1 }).then((res) => {
          if (res.venues.length > 0 && res.venues[0]) {
            setCampuses([{ id: res.venues[0].campusId, name: res.venues[0].campusName }]);
            setSelectedCampusId(res.venues[0].campusId);
          }
        }).catch(() => {});
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampusId) {
      setError("Please select a university campus.");
      return;
    }
    if (!name.trim()) {
      setError("Please enter the venue name.");
      return;
    }
    if (!code.trim() || code.trim().length < 2) {
      setError("Please enter a valid unique venue code (e.g. AUD-01).");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const facilities = {
        wifi,
        projector,
        sound_system: soundSystem,
        ac,
        wheelchair_accessible: wheelchair,
        video_conferencing: videoConf,
      };

      const res = await venuesClient.createVenue({
        campusId: selectedCampusId,
        name: name.trim(),
        code: code.trim().toUpperCase(),
        venueType,
        building: building.trim() || null,
        floor: floor.trim() || null,
        capacity: Number(capacity),
        facilities,
        isBookable,
      });

      router.push(`/venues/${res.venue.id}`);
    } catch (err: any) {
      setError(err?.message || "Failed to create venue.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-[#627080]">
          <Link href="/venues" className="hover:text-[#176B63] transition-colors">
            Venues Catalog
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#202A35]">Add New Venue</span>
        </div>

        {/* Header */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#E6F4F6] text-[#238A91]">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#202A35]">Create University Venue</h1>
              <p className="text-xs text-[#627080] mt-0.5">
                Register a new campus space, auditorium, or classroom for event scheduling.
              </p>
            </div>
          </div>

          <Link
            href="/venues"
            className="px-3 py-1.5 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#627080] hover:text-[#202A35] hover:bg-[#F6F8F9] transition-colors flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </Link>
        </div>

        {/* Form Card */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-5">
          {/* Campus and Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="venue-campus" className="block text-xs font-semibold text-[#202A35] mb-1">
                Campus Location <span className="text-[#C5221F]">*</span>
              </label>
              <select
                id="venue-campus"
                value={selectedCampusId}
                onChange={(e) => setSelectedCampusId(e.target.value)}
                className="w-full text-sm rounded-xl border border-[#E2E7EB] bg-white px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                required
              >
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="venue-code" className="block text-xs font-semibold text-[#202A35] mb-1">
                Unique Venue Code <span className="text-[#C5221F]">*</span>
              </label>
              <input
                id="venue-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. AUD-01, LAB-204"
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] uppercase focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                required
              />
            </div>
          </div>

          {/* Name & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="venue-name" className="block text-xs font-semibold text-[#202A35] mb-1">
                Venue Name <span className="text-[#C5221F]">*</span>
              </label>
              <input
                id="venue-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dr. APJ Abdul Kalam Grand Auditorium"
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                required
              />
            </div>

            <div>
              <label htmlFor="venue-type" className="block text-xs font-semibold text-[#202A35] mb-1">
                Space Type <span className="text-[#C5221F]">*</span>
              </label>
              <select
                id="venue-type"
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
          </div>

          {/* Building, Floor & Capacity */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="venue-building" className="block text-xs font-semibold text-[#202A35] mb-1">
                Building Complex
              </label>
              <input
                id="venue-building"
                type="text"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                placeholder="e.g. Ramanujan Block"
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
              />
            </div>

            <div>
              <label htmlFor="venue-floor" className="block text-xs font-semibold text-[#202A35] mb-1">
                Floor
              </label>
              <input
                id="venue-floor"
                type="text"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                placeholder="e.g. Ground Floor, 2nd Floor"
                className="w-full text-sm rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
              />
            </div>

            <div>
              <label htmlFor="venue-capacity" className="block text-xs font-semibold text-[#202A35] mb-1">
                Max Capacity (Seats) <span className="text-[#C5221F]">*</span>
              </label>
              <input
                id="venue-capacity"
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

          {/* Bookable status */}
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

          {/* Submit Action */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#F0F3F5]">
            <Link
              href="/venues"
              className="px-4 py-2 text-xs font-medium text-[#627080] hover:text-[#202A35] transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#176B63] hover:bg-[#12574F] text-white shadow-xs transition-colors flex items-center gap-1.5"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <Save className="w-3.5 h-3.5" />
              <span>Create Venue</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
