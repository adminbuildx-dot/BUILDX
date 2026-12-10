import React from "react";
import { BUILDX_TEAM_CONFIG } from "../../data/teamData";
import { LeadershipProfileCard } from "./LeadershipProfileCard";
import { TeamMembersCarousel } from "./TeamMembersCarousel";

export const MeetOurTeamSection: React.FC = () => {
  const { facultyCoordinator, teamLead, teamMembers } = BUILDX_TEAM_CONFIG;

  return (
    <section
      id="team"
      aria-labelledby="meet-our-team-heading"
      className="relative overflow-x-clip border-t border-[#E6EFFC] bg-gradient-to-b from-white via-[#F6FAFF] to-[#F3F8FF] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-extrabold tracking-[0.18em] text-[#0055F5] uppercase">
            THE PEOPLE BEHIND BUILD-X
          </p>
          <h2
            id="meet-our-team-heading"
            className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl"
          >
            Meet Our <span className="text-[#0055F5]">Team</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#475569] sm:text-base">
            Meet the passionate minds behind Build-X, working together to empower student
            innovation, collaboration and creativity.
          </p>
        </div>

        {/* Part A — Stationary, Centered Side-by-Side Leadership Row */}
        <div
          className="mx-auto mt-10 grid max-w-[748px] grid-cols-1 items-stretch justify-items-center gap-6 sm:grid-cols-2"
          aria-label="Build-X Coordinator and Team Lead"
        >
          <LeadershipProfileCard profile={facultyCoordinator} />
          <LeadershipProfileCard profile={teamLead} />
        </div>

        {/* Part B — Continuous Infinite Horizontal Carousel of 7 Student Team Members */}
        <TeamMembersCarousel members={teamMembers} />
      </div>
    </section>
  );
};
