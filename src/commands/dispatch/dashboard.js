const { SlashCommandBuilder } = require('discord.js');
const prisma = require('../../db');
const { requireDispatch } = require('../../utils/permissions');
const { dashboardEmbed } = require('../../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('dashboard')
    .setDescription('View the dispatch dashboard (Dispatch Manager)'),

  async execute(interaction) {
    if (!(await requireDispatch(interaction))) return;

    await interaction.deferReply();

    const now = new Date();

    // Week start (Monday)
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1);
    weekStart.setHours(0, 0, 0, 0);

    const [
      openJobs,
      claimedJobs,
      inProgressJobs,
      pendingReview,
      completedThisWeek,
      flaggedJobs,
      activeCleaners,
    ] = await Promise.all([
      prisma.job.count({ where: { status: 'OPEN' } }),
      prisma.job.count({ where: { status: 'CLAIMED' } }),
      prisma.job.count({ where: { status: 'IN_PROGRESS' } }),
      prisma.job.count({ where: { status: 'PENDING_REVIEW' } }),
      prisma.job.count({ where: { status: 'COMPLETED', updatedAt: { gte: weekStart } } }),
      prisma.job.count({ where: { status: 'FLAGGED' } }),
      prisma.cleaner.count({ where: { status: 'ACTIVE' } }),
    ]);

    // Late jobs — claimed/in-progress past their time window
    const lateJobs = await prisma.job.count({
      where: {
        status: { in: ['CLAIMED', 'IN_PROGRESS'] },
        timeWindowEnd: { lt: now },
      },
    });

    // No-show alerts (recent, last 24 hours)
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const noShowAlerts = await prisma.auditLog.count({
      where: {
        action: 'DISCIPLINE_SUSPENSION',
        createdAt: { gte: oneDayAgo },
      },
    });

    // Weekly revenue
    const completedJobsThisWeek = await prisma.job.findMany({
      where: { status: 'COMPLETED', updatedAt: { gte: weekStart } },
      select: { currentPay: true },
    });
    const weeklyRevenue = completedJobsThisWeek.reduce((sum, j) => sum + j.currentPay, 0);

    const embed = dashboardEmbed({
      openJobs,
      claimedJobs,
      inProgressJobs,
      pendingReview,
      completedThisWeek,
      flaggedJobs,
      lateJobs,
      noShowAlerts,
      activeCleaners,
      weeklyRevenue,
    });

    await interaction.editReply({ embeds: [embed] });
  },
};
