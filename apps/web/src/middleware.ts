import { NextResponse, type NextRequest } from "next/server";
import { isWebAiEnabled } from "./lib/ai-feature-flag";

export function middleware(request: NextRequest) {
  if (!isWebAiEnabled()) {
    const redirectUrl = new URL("/dashboard", request.url);
    return NextResponse.redirect(redirectUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/chat", "/chat/:path*"],
};
