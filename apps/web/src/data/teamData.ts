import { BuildXTeamProfile } from "../types";

/**
 * Centralized Meet Our Team configuration for Build-X.
 *
 * Replace the placeholder names, designations, academic years, branches,
 * and place actual photographs inside `/public/assets/team/`:
 *   - /public/assets/team/faculty-coordinator.webp
 *   - /public/assets/team/team-lead.webp
 *   - /public/assets/team/member-01.webp ... /public/assets/team/member-07.webp
 *
 * NOTE: The Faculty Coordinator profile is strictly informational for
 * acknowledging the person coordinating Build-X platform development.
 * It does not grant or create any faculty login, role, or dashboard access.
 */
export const BUILDX_TEAM_CONFIG: {
  facultyCoordinator: BuildXTeamProfile;
  teamLead: BuildXTeamProfile;
  teamMembers: BuildXTeamProfile[];
} = {
  facultyCoordinator: {
    id: "bx-faculty-coordinator",
    fullName: "Faculty Coordinator",
    role: "Faculty Coordinator",
    designation: "Coordinator · Academic Designation",
    branch: "Department / Branch",
    photoPath: "/assets/team/faculty-coordinator.webp",
    displayOrder: 1,
    isPlaceholder: true,
  },
  teamLead: {
    id: "bx-team-lead",
    fullName: "Team Lead",
    role: "Team Lead",
    academicYear: "Academic Year",
    branch: "Branch / Department",
    photoPath: "/assets/team/team-lead.webp",
    displayOrder: 2,
    isPlaceholder: true,
  },
  teamMembers: [
    {
      id: "bx-member-01",
      fullName: "Team Member 01",
      role: "Team Member",
      academicYear: "Academic Year",
      branch: "Branch / Department",
      photoPath: "/assets/team/member-01.webp",
      displayOrder: 3,
      isPlaceholder: true,
    },
    {
      id: "bx-member-02",
      fullName: "Team Member 02",
      role: "Team Member",
      academicYear: "Academic Year",
      branch: "Branch / Department",
      photoPath: "/assets/team/member-02.webp",
      displayOrder: 4,
      isPlaceholder: true,
    },
    {
      id: "bx-member-03",
      fullName: "Team Member 03",
      role: "Team Member",
      academicYear: "Academic Year",
      branch: "Branch / Department",
      photoPath: "/assets/team/member-03.webp",
      displayOrder: 5,
      isPlaceholder: true,
    },
    {
      id: "bx-member-04",
      fullName: "Team Member 04",
      role: "Team Member",
      academicYear: "Academic Year",
      branch: "Branch / Department",
      photoPath: "/assets/team/member-04.webp",
      displayOrder: 6,
      isPlaceholder: true,
    },
    {
      id: "bx-member-05",
      fullName: "Team Member 05",
      role: "Team Member",
      academicYear: "Academic Year",
      branch: "Branch / Department",
      photoPath: "/assets/team/member-05.webp",
      displayOrder: 7,
      isPlaceholder: true,
    },
    {
      id: "bx-member-06",
      fullName: "Team Member 06",
      role: "Team Member",
      academicYear: "Academic Year",
      branch: "Branch / Department",
      photoPath: "/assets/team/member-06.webp",
      displayOrder: 8,
      isPlaceholder: true,
    },
    {
      id: "bx-member-07",
      fullName: "Team Member 07",
      role: "Team Member",
      academicYear: "Academic Year",
      branch: "Branch / Department",
      photoPath: "/assets/team/member-07.webp",
      displayOrder: 9,
      isPlaceholder: true,
    },
  ],
};
