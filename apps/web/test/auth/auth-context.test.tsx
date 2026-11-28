import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { AuthProvider, useAuth } from "../../src/contexts/AuthContext";
import { authClient } from "../../src/lib/auth/client";

function TestConsumer() {
  const { user, status, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="user">{user ? user.email : "none"}</span>
      <button onClick={() => login({ email: "hod.cse@iitb.ac.in", password: "DemoPass123!" })}>
        Trigger Login
      </button>
      <button onClick={() => logout()}>Trigger Logout</button>
    </div>
  );
}

describe("AuthContext & useAuth Hook (Prompt 29)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("initializes as unauthenticated when no active cookie session exists", async () => {
    vi.spyOn(authClient, "getMe").mockRejectedValueOnce(new Error("Unauthorized"));

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    // After refreshSession resolves:
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByTestId("status").textContent).toBe("unauthenticated");
    expect(screen.getByTestId("user").textContent).toBe("none");
  });

  it("restores authenticated session on mount if getMe succeeds", async () => {
    vi.spyOn(authClient, "getMe").mockResolvedValueOnce({
      status: "ok",
      user: {
        id: "usr-hod",
        email: "hod.cse@iitb.ac.in",
        fullName: "Prof. Ananya Sharma",
        accountStatus: "ACTIVE",
        isSuperadmin: false,
      },
      principal: {
        userId: "usr-hod",
        activeUniversityId: "univ-1",
        activeMembershipId: "mem-hod",
        isSuperadmin: false,
        roles: ["HOD"],
        permissions: ["approval.decide"],
      },
      memberships: [],
    });

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByTestId("status").textContent).toBe("authenticated");
    expect(screen.getByTestId("user").textContent).toBe("hod.cse@iitb.ac.in");
  });

  it("transitions to authenticated state on login and resets to unauthenticated on logout", async () => {
    vi.spyOn(authClient, "getMe")
      .mockRejectedValueOnce(new Error("Unauthorized")) // on mount
      .mockResolvedValueOnce({
        status: "ok",
        user: {
          id: "usr-hod",
          email: "hod.cse@iitb.ac.in",
          fullName: "Prof. Ananya Sharma",
          accountStatus: "ACTIVE",
          isSuperadmin: false,
        },
        principal: {
          userId: "usr-hod",
          activeUniversityId: "univ-1",
          activeMembershipId: "mem-hod",
          isSuperadmin: false,
          roles: ["HOD"],
          permissions: ["approval.decide"],
        },
        memberships: [],
      }); // on post-login getMe

    vi.spyOn(authClient, "login").mockResolvedValueOnce({
      status: "ok",
      token: "hod-session-token",
      bearerHeader: "Bearer hod-session-token",
      user: {
        id: "usr-hod",
        email: "hod.cse@iitb.ac.in",
        fullName: "Prof. Ananya Sharma",
        accountStatus: "ACTIVE",
        isSuperadmin: false,
      },
      principal: {
        userId: "usr-hod",
        activeUniversityId: "univ-1",
        activeMembershipId: "mem-hod",
        isSuperadmin: false,
        roles: ["HOD"],
        permissions: ["approval.decide"],
      },
    });

    vi.spyOn(authClient, "logout").mockResolvedValueOnce({
      status: "ok",
      message: "Logged out successfully",
    });

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    // Trigger Login
    await act(async () => {
      screen.getByText("Trigger Login").click();
    });

    expect(screen.getByTestId("status").textContent).toBe("authenticated");
    expect(screen.getByTestId("user").textContent).toBe("hod.cse@iitb.ac.in");

    // Trigger Logout
    await act(async () => {
      screen.getByText("Trigger Logout").click();
    });

    expect(screen.getByTestId("status").textContent).toBe("unauthenticated");
    expect(screen.getByTestId("user").textContent).toBe("none");
  });
});

