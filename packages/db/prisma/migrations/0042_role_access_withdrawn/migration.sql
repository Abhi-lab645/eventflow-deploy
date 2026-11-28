-- Safe additive enum expansion (must commit before referencing in RLS policy).
ALTER TYPE "RoleAccessStatus" ADD VALUE IF NOT EXISTS 'WITHDRAWN';
