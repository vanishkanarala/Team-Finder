import type { MatchBreakdown, MatchMode, Project, SkillGapResult, SkillLevel, UserProfile } from './types.ts';

const LEVEL_WEIGHT: Record<SkillLevel, number> = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
  Expert: 4,
};

function norm(s: string): string {
  return s.trim().toLowerCase();
}

export function computeCompatibility(
  viewer: UserProfile,
  candidate: UserProfile,
  mode: MatchMode = 'complementary'
): MatchBreakdown {
  const viewerSkills = new Map(viewer.skills.map((s) => [norm(s.name), s]));
  const candidateSkills = new Map(candidate.skills.map((s) => [norm(s.name), s]));

  // Complementary skills = high-value skills candidate brings that viewer doesn't have or is weaker in
  const complementarySkills: string[] = [];
  const sharedSkills: string[] = [];
  let complementScoreRaw = 0;

  for (const [key, skill] of candidateSkills.entries()) {
    const mine = viewerSkills.get(key);
    const weight = LEVEL_WEIGHT[skill.level] ?? 2;
    if (!mine) {
      complementarySkills.push(skill.name);
      complementScoreRaw += 10 + weight * 3;
    } else {
      sharedSkills.push(skill.name);
      if ((LEVEL_WEIGHT[mine.level] ?? 2) + 1 < weight) {
        complementarySkills.push(`${skill.name} (${skill.level})`);
        complementScoreRaw += 7 + weight * 2;
      }
    }
  }

  const sharedSkillCount = sharedSkills.length;
  const skillComplementarity = Math.min(
    100,
    Math.round(Math.min(82, complementScoreRaw * 1.15) + Math.min(18, sharedSkillCount * 6))
  );

  // Direct overlap against the viewer's entered skills
  const overlapDenom = Math.max(1, viewerSkills.size);
  const unionDenom = Math.max(1, viewerSkills.size + candidateSkills.size - sharedSkillCount);
  const skillOverlap =
    viewerSkills.size === 0 || candidateSkills.size === 0
      ? 0
      : Math.min(
          100,
          Math.round((sharedSkillCount / overlapDenom) * 70 + (sharedSkillCount / unionDenom) * 30)
        );

  // Interest overlap
  const viewerInterests = new Set(viewer.interests.map(norm));
  const sharedInterests: string[] = [];
  for (const interest of candidate.interests) {
    if (viewerInterests.has(norm(interest))) {
      sharedInterests.push(interest);
    }
  }
  const denom = Math.max(1, Math.min(viewer.interests.length, candidate.interests.length));
  const interestOverlap =
    viewer.interests.length === 0 || candidate.interests.length === 0
      ? 0
      : Math.min(100, Math.round((sharedInterests.length / denom) * 90 + (sharedInterests.length > 0 ? 10 : 0)));

  // Availability alignment
  let availabilityScore = 40;
  if (candidate.availability === 'Available') availabilityScore = 100;
  else if (candidate.availability === 'Open to Teams') availabilityScore = 88;
  else availabilityScore = 36;

  // Same college bonus (tiny tie-breaker)
  const campusBonus = norm(viewer.college) === norm(candidate.college) ? 4 : 0;

  let rawScore = 0;
  if (mode === 'shared') {
    rawScore = skillOverlap * 0.55 + interestOverlap * 0.27 + availabilityScore * 0.18 + campusBonus;
  } else if (mode === 'interests') {
    rawScore = interestOverlap * 0.58 + skillComplementarity * 0.26 + availabilityScore * 0.16 + campusBonus;
  } else {
    rawScore = skillComplementarity * 0.45 + interestOverlap * 0.35 + availabilityScore * 0.20 + campusBonus;
  }

  const minFloor =
    (mode === 'shared' && sharedSkillCount === 0 && sharedInterests.length === 0) ||
    (mode === 'interests' && sharedInterests.length === 0)
      ? 14
      : 22;
  const score = Math.max(minFloor, Math.min(99, Math.round(rawScore)));

  // Clear human-readable match reason tailored to active mode
  const parts: string[] = [];
  if (mode === 'interests') {
    if (sharedInterests.length > 0) {
      parts.push(`Shares interest in ${sharedInterests.slice(0, 3).join(', ')}`);
    } else if (viewer.interests.length === 0) {
      parts.push('Add your interests above to unlock interest-based matching');
    } else {
      parts.push(`Explores ${candidate.interests.slice(0, 2).join(' & ') || 'adjacent topics'}`);
    }
    if (complementarySkills.length > 0) {
      parts.push(`brings ${complementarySkills.slice(0, 2).join(' & ')}`);
    } else if (sharedSkills.length > 0) {
      parts.push(`shares ${sharedSkills.slice(0, 2).join(' & ')} skills`);
    }
  } else if (mode === 'shared') {
    if (sharedSkills.length > 0) {
      parts.push(`Shares ${sharedSkills.slice(0, 3).join(', ')} with your skill list`);
    } else if (viewerSkills.size === 0) {
      parts.push('Add your skills above to unlock exact skill-overlap matching');
    } else {
      parts.push(`No direct skill overlap yet — brings ${complementarySkills.slice(0, 2).join(' & ') || 'adjacent skills'}`);
    }
    if (sharedInterests.length > 0) {
      parts.push(`shares interest in ${sharedInterests.slice(0, 2).join(' and ')}`);
    }
  } else {
    if (complementarySkills.length > 0) {
      parts.push(`Brings ${complementarySkills.slice(0, 2).join(' & ')} to complement your stack`);
    } else {
      parts.push('Strong overlapping fluency across your core skills');
    }
    if (sharedInterests.length > 0) {
      parts.push(`shares interest in ${sharedInterests.slice(0, 2).join(' and ')}`);
    }
  }

  if (candidate.availability === 'Available') {
    parts.push('available to join immediately');
  } else if (candidate.availability === 'Open to Teams') {
    parts.push('open to new team invites');
  } else {
    parts.push('currently focused on active builds');
  }

  const reason = parts[0] + (parts.length > 1 ? `; ${parts.slice(1).join(' and ')}.` : '.');

  return {
    score,
    matchMode: mode,
    skillComplementarity,
    skillOverlap,
    interestOverlap,
    availabilityScore,
    sharedInterests,
    sharedSkills: sharedSkills.slice(0, 6),
    complementarySkills: complementarySkills.slice(0, 4),
    reason,
  };
}

export function analyzeProjectSkillGap(
  project: Project,
  allUsers: UserProfile[],
  viewer?: UserProfile
): SkillGapResult {
  // Gather all required skills across techStack + open/all project roles
  const requiredMap = new Map<string, string>();
  for (const s of project.techStack) {
    if (s.trim()) requiredMap.set(norm(s), s.trim());
  }
  for (const role of project.roles) {
    for (const s of role.requiredSkills) {
      if (s.trim()) requiredMap.set(norm(s), s.trim());
    }
  }

  const memberSet = new Set(project.memberIds);
  const teamMembers = allUsers.filter((u) => memberSet.has(u.id));

  const teamSkillSet = new Set<string>();
  for (const member of teamMembers) {
    for (const skill of member.skills) {
      teamSkillSet.add(norm(skill.name));
    }
  }

  const requiredSkills = Array.from(requiredMap.values());
  const coveredSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const [key, display] of requiredMap.entries()) {
    if (teamSkillSet.has(key)) {
      coveredSkills.push(display);
    } else {
      missingSkills.push(display);
    }
  }

  const coveragePercent =
    requiredSkills.length === 0 ? 100 : Math.round((coveredSkills.length / requiredSkills.length) * 100);

  const missingSet = new Set(missingSkills.map(norm));

  const suggestedStudents = allUsers
    .filter((u) => !memberSet.has(u.id))
    .map((student) => {
      const fillsSkills = student.skills
        .filter((s) => missingSet.has(norm(s.name)))
        .map((s) => s.name);

      const availBonus = student.availability === 'Available' ? 12 : student.availability === 'Open to Teams' ? 7 : 0;
      const baseCompat = viewer ? computeCompatibility(viewer, student).score : 70;
      const gapScore =
        missingSkills.length > 0
          ? Math.min(99, Math.round((fillsSkills.length / missingSkills.length) * 58 + baseCompat * 0.34 + availBonus))
          : baseCompat;

      const reason =
        fillsSkills.length > 0
          ? `Directly covers ${fillsSkills.join(', ')}${student.availability === 'Available' ? ' and is ready to join now' : ''}.`
          : `Adds depth in ${student.skills.slice(0, 2).map((s) => s.name).join(' & ')} across adjacent project roles.`;

      return {
        student,
        fillsSkills,
        matchScore: gapScore,
        reason,
      };
    })
    .filter((item) => missingSkills.length === 0 || item.fillsSkills.length > 0)
    .sort((a, b) => b.fillsSkills.length - a.fillsSkills.length || b.matchScore - a.matchScore)
    .slice(0, 6);

  return {
    projectId: project.id,
    requiredSkills,
    coveredSkills,
    missingSkills,
    coveragePercent,
    teamMembersCount: teamMembers.length,
    suggestedStudents,
  };
}
