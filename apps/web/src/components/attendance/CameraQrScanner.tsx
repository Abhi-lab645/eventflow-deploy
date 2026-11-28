"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Camera, CameraOff, RefreshCw, AlertCircle } from "lucide-react";
import jsQR from "jsqr";

interface CameraQrScannerProps {
  onScan: (decodedText: string) => void;
  isProcessing?: boolean;
  paused?: boolean;
}

export function CameraQrScanner({
  onScan,
  isProcessing = false,
  paused = false,
}: CameraQrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  const stopCamera = useCallback(() => {
    if (animFrameIdRef.current) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const scanFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !cameraActive) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: "dontInvert",
        });

        if (code && code.data && !isProcessing && !paused) {
          onScan(code.data);
        }
      }
    }

    if (cameraActive) {
      animFrameIdRef.current = requestAnimationFrame(scanFrame);
    }
  }, [cameraActive, isProcessing, paused, onScan]);

  const startCamera = async () => {
    setErrorMessage(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMessage(
          "Camera access is not supported by your browser. Please use manual code entry."
        );
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setHasPermission(true);
      setCameraActive(true);
    } catch (err: any) {
      console.error("Camera access error:", err);
      setCameraActive(false);
      setHasPermission(false);
      if (
        err.name === "NotAllowedError" ||
        err.name === "PermissionDeniedError"
      ) {
        setErrorMessage(
          "Camera permission was denied. Please allow camera access in your browser settings or use manual code entry."
        );
      } else if (
        err.name === "NotFoundError" ||
        err.name === "DevicesNotFoundError"
      ) {
        setErrorMessage(
          "No camera hardware detected. Please use the manual code entry option below."
        );
      } else {
        setErrorMessage(
          err.message ||
            "Unable to start camera stream. Please try manual code entry."
        );
      }
    }
  };

  useEffect(() => {
    if (cameraActive) {
      animFrameIdRef.current = requestAnimationFrame(scanFrame);
    }
    return () => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
    };
  }, [cameraActive, scanFrame]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return (
    <div className="flex flex-col items-center space-y-4">
      {/* Viewfinder Window */}
      <div className="relative w-full max-w-md aspect-[4/3] rounded-3xl overflow-hidden bg-slate-900 border-2 border-ef-border shadow-md flex items-center justify-center">
        {/* Hidden video and canvas */}
        <video
          ref={videoRef}
          playsInline
          muted
          className={`w-full h-full object-cover ${
            cameraActive ? "block" : "hidden"
          }`}
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Camera inactive placeholder */}
        {!cameraActive && (
          <div className="flex flex-col items-center justify-center p-6 text-center text-slate-400 space-y-3">
            <div className="h-16 w-16 rounded-full bg-slate-800 flex items-center justify-center text-slate-300">
              <Camera className="h-8 w-8" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                Camera is Inactive
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Tap &ldquo;Start Camera&rdquo; to begin scanning attendee QR tickets.
              </p>
            </div>
          </div>
        )}

        {/* Viewfinder overlay reticle when camera is active */}
        {cameraActive && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            {/* Darkened edges backdrop */}
            <div className="absolute inset-0 border-[36px] border-black/40 rounded-3xl" />

            {/* Target Reticle Frame */}
            <div className="relative w-56 h-56 rounded-2xl border-2 border-teal-400/80 shadow-[0_0_20px_rgba(20,184,166,0.3)]">
              {/* Corner brackets */}
              <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-teal-400 rounded-tl-lg" />
              <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-teal-400 rounded-tr-lg" />
              <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-teal-400 rounded-bl-lg" />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-teal-400 rounded-br-lg" />

              {/* Animated laser scan line */}
              <div className="absolute inset-x-2 top-2 h-0.5 bg-gradient-to-r from-transparent via-teal-400 to-transparent shadow-[0_0_8px_rgba(45,212,191,0.8)] animate-[scan_2s_ease-in-out_infinite]" />
            </div>

            {/* Processing indicator */}
            {isProcessing && (
              <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center pointer-events-auto">
                <div className="flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 shadow-lg">
                  <RefreshCw className="h-4 w-4 animate-spin text-[var(--color-accent-teal)]" />
                  Verifying Ticket...
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Error state */}
      {errorMessage && (
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex items-start gap-2.5 shadow-xs">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold">Camera Notice: </span>
            {errorMessage}
          </div>
        </div>
      )}

      {/* Camera Controls */}
      <div className="flex items-center gap-3">
        {!cameraActive ? (
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex items-center gap-2 rounded-2xl bg-[var(--color-accent-teal)] px-5 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-[var(--color-accent-teal-hover)] transition cursor-pointer"
          >
            <Camera className="h-4 w-4" />
            Start Camera Scanner
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition cursor-pointer"
          >
            <CameraOff className="h-4 w-4 text-slate-500" />
            Stop Camera
          </button>
        )}
      </div>
    </div>
  );
}
