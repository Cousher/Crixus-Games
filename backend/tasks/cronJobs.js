const cron = require('node-cron');
const User = require('../models/User');
const { settleWeeklyLeagues } = require('../utils/leagues');
const { expireOverdueDuels } = require('../games/duel');

module.exports = {
    startCronJobs: function (io) {

        // Schedule a task to run every Wednesday at 8 pm Argentina time (UTC-3)
        cron.schedule('0 20 * * 3', async () => {
            try {
                // Settle all 5 weekly leagues: pays Top 3 prizes per league,
                // promotes top performers, and demotes inactive upper-tier players.
                await settleWeeklyLeagues(io);

                // Reset weekly winnings for all users
                await User.updateMany({}, { weeklyWinnings: 0 });

                console.log('Weekly leagues settled & winnings reset successfully.');
            } catch (error) {
                console.error('Error resetting weekly winnings:', error);
            }
        }, { timezone: 'America/Argentina/Buenos_Aires' });

        // Sweep expired 1v1 open duels every 15 minutes so creators never lose escrowed stakes
        cron.schedule('*/15 * * * *', async () => {
            try {
                const count = await expireOverdueDuels(io);
                if (count > 0) {
                    console.log(`Refunded ${count} expired 1v1 duel(s).`);
                }
            } catch (error) {
                console.error('Error expiring overdue duels:', error);
            }
        });
    }
}