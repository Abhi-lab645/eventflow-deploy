export interface SyntheticPersonaSpec {
  key: string;
  fullName: string;
  email: string;
  roleCode:
    | "UNIVERSITY_ADMIN"
    | "HOD"
    | "FACULTY_ADVISOR"
    | "ORGANIZER"
    | "FINANCE_OFFICER"
    | "VOLUNTEER"
    | "JUDGE"
    | "STUDENT";
  assignCseDepartment: boolean;
}

export const SYNTHETIC_PASSWORD = process.env.E2E_SYNTHETIC_PASSWORD || "LifecycleTest#2026!";
export const BOOTSTRAP_ADMIN_EMAIL =
  process.env.E2E_BOOTSTRAP_ADMIN_EMAIL || "lifecycle.admin.20261127@example.test";

export const UNIVERSITY_CONFIG = {
  name: "EventFlow Test University",
  slug: "eventflow-test-university",
  code: "EFTU",
  campusName: "Innovation Campus",
  campusCode: "INNOV",
  campusCity: "Bengaluru",
  departmentName: "Computer Science & Engineering",
  departmentCode: "CSE",
  categoryName: "Technical Hackathons",
  categoryCode: "TECH_HACKATHON",
};

export const PRIMARY_EVENT_CONFIG = {
  title: "National University Innovation & Technology Hackathon",
  shortDescription: "Student innovation and technical project competition across university departments.",
  fullDescription:
    "Annual one-day offline university innovation hackathon bringing engineering students, faculty mentors, and industry judges together to build practical campus prototypes.",
  maxCapacity: 8,
  estimatedBudgetRupees: 100000,
  estimatedBudgetPaise: "10000000",
};

export const SYNTHETIC_PERSONAS: SyntheticPersonaSpec[] = [
  { key: "uniAdmin", fullName: "Dr. Kavita Rao", email: "uni.admin@eftu.edu.test", roleCode: "UNIVERSITY_ADMIN", assignCseDepartment: false },
  { key: "hod", fullName: "Prof. Arvind Nair", email: "hod.cse@eftu.edu.test", roleCode: "HOD", assignCseDepartment: true },
  { key: "faculty", fullName: "Dr. Meera Kulkarni", email: "faculty.approver@eftu.edu.test", roleCode: "FACULTY_ADVISOR", assignCseDepartment: true },
  { key: "organizer", fullName: "Siddharth Verma", email: "organizer.lead@eftu.edu.test", roleCode: "ORGANIZER", assignCseDepartment: true },
  { key: "finance", fullName: "Nandini Iyer", email: "finance.officer@eftu.edu.test", roleCode: "FINANCE_OFFICER", assignCseDepartment: false },
  { key: "teamLead", fullName: "Raghav Menon", email: "team.lead@eftu.edu.test", roleCode: "ORGANIZER", assignCseDepartment: true },
  { key: "volunteerA", fullName: "Aisha Khan", email: "volunteer.a@eftu.edu.test", roleCode: "VOLUNTEER", assignCseDepartment: true },
  { key: "volunteerB", fullName: "Devansh Joshi", email: "volunteer.b@eftu.edu.test", roleCode: "VOLUNTEER", assignCseDepartment: true },
  { key: "qrOperator", fullName: "Kiran Deshmukh", email: "qr.operator@eftu.edu.test", roleCode: "VOLUNTEER", assignCseDepartment: true },
  { key: "judgeA", fullName: "Dr. Sanjay Patel", email: "judge.a@eftu.edu.test", roleCode: "JUDGE", assignCseDepartment: false },
  { key: "judgeB", fullName: "Prof. Rohini Sen", email: "judge.b@eftu.edu.test", roleCode: "JUDGE", assignCseDepartment: false },
  ...Array.from({ length: 12 }, (_, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    return {
      key: `student${num}`,
      fullName: `Synthetic Student ${num}`,
      email: `student.${num}@eftu.edu.test`,
      roleCode: "STUDENT" as const,
      assignCseDepartment: true,
    };
  }),
];
