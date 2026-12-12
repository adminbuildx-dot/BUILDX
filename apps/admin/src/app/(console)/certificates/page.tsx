import { can, requirePermission } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { EmptyState } from "@buildx/ui/blocks/states";
import { Badge } from "@buildx/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@buildx/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@buildx/ui/components/table";
import { formatDate } from "@buildx/utils";
import { Award } from "lucide-react";
import type { Metadata } from "next";
import { IssueForm, RevokeButton } from "./certificate-forms";

export const metadata: Metadata = { title: "Certificates" };

export default async function CertificatesAdminPage() {
  const access = await requirePermission("certificates:read");
  const supabase = await createClient();
  const { data: certs, error } = await supabase
    .from("buildx_certificates")
    .select(
      "id, certificate_number, certificate_title, student_id, issued_at, status, verification_code",
    )
    .order("issued_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  const studentIds = [...new Set((certs ?? []).map((certificate) => certificate.student_id))];
  const { data: profiles, error: profilesError } = studentIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", studentIds)
    : { data: [], error: null };
  if (profilesError) throw profilesError;
  const studentNames = new Map(
    (profiles ?? []).map((profile) => [profile.id, profile.full_name ?? "BuildX student"]),
  );
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://buildxsvce.me";

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Certificates"
        description="Issue and revoke certificates using the production certificate workflow."
      />
      {can(access, "certificates:issue") ? <IssueForm /> : null}
      <Card>
        <CardHeader>
          <CardTitle>Recently issued</CardTitle>
        </CardHeader>
        <CardContent>
          {certs?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Certificate number</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Certificate</TableHead>
                  <TableHead>Issued</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-24" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {certs.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs">
                      <a
                        className="underline"
                        href={`${site}/verify/${c.verification_code}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {c.certificate_number}
                      </a>
                    </TableCell>
                    <TableCell>{studentNames.get(c.student_id) ?? "BuildX student"}</TableCell>
                    <TableCell>{c.certificate_title}</TableCell>
                    <TableCell>{formatDate(c.issued_at)}</TableCell>
                    <TableCell>
                      {c.status !== "revoked" ? (
                        <Badge variant="success">{c.status}</Badge>
                      ) : (
                        <Badge variant="danger">Revoked</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {c.status !== "revoked" && can(access, "certificates:revoke") ? (
                        <RevokeButton certificateId={c.id} />
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState icon={Award} title="No certificates issued yet" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
