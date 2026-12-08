import { dbVars } from '../database';

import sqliteService from '../sqlite.js';

const mutualGraph = {
    async getMutualGraphSnapshot() {
        const snapshot = new Map();
        if (!dbVars.userPrefix) {
            return snapshot;
        }
        const friendTable = `${dbVars.userPrefix}_mutual_graph_friends`;
        const linkTable = `${dbVars.userPrefix}_mutual_graph_links`;
        await sqliteService.execute((dbRow) => {
            const friendId = dbRow[0];
            if (friendId && !snapshot.has(friendId)) {
                snapshot.set(friendId, []);
            }
        }, `SELECT friend_id FROM ${friendTable}`);
        await sqliteService.execute((dbRow) => {
            const friendId = dbRow[0];
            const mutualId = dbRow[1];
            if (!friendId || !mutualId) {
                return;
            }
            let list = snapshot.get(friendId);
            if (!list) {
                list = [];
                snapshot.set(friendId, list);
            }
            list.push(mutualId);
        }, `SELECT friend_id, mutual_id FROM ${linkTable}`);
        return snapshot;
    },

    /**
     * @param {Map<string, string[]>} entries
     * @param {string[][]} [groupRows] [friendId, groupId, groupName]
     */
    async saveMutualGraphSnapshot(entries, groupRows = []) {
        if (!dbVars.userPrefix) {
            return;
        }
        const friendTable = `${dbVars.userPrefix}_mutual_graph_friends`;
        const linkTable = `${dbVars.userPrefix}_mutual_graph_links`;
        const metaTable = `${dbVars.userPrefix}_mutual_graph_meta`;
        const pairs = entries instanceof Map ? entries : new Map();
        await sqliteService.executeNonQuery('BEGIN');
        try {
            await sqliteService.executeNonQuery(
                `DELETE FROM ${linkTable} WHERE friend_id NOT IN (SELECT friend_id FROM ${metaTable} WHERE opted_out = 1)`
            );
            await sqliteService.executeNonQuery(
                `DELETE FROM ${friendTable} WHERE friend_id NOT IN (SELECT friend_id FROM ${metaTable} WHERE opted_out = 1)`
            );
            await sqliteService.executeNonQuery(`DELETE FROM ${dbVars.userPrefix}_mutual_graph_groups`);
            if (groupRows.length > 0) {
                // One JSON param: ~100k rows cross the bridge as a single string, no escaping or variable limit
                await sqliteService.executeNonQuery(
                    `INSERT OR IGNORE INTO ${dbVars.userPrefix}_mutual_graph_groups (friend_id, group_id, group_name)
                    SELECT value->>0, value->>1, value->>2 FROM json_each(@rows)`,
                    { '@rows': JSON.stringify(groupRows) }
                );
            }
            if (pairs.size === 0) {
                await sqliteService.executeNonQuery('COMMIT');
                return;
            }
            // Also clean links for friends in the new entries even if they
            // were previously opted_out. We have fresh data for them now so
            // old links must not linger.
            let idsToClean = '';
            pairs.forEach((_, friendId) => {
                if (!friendId) return;
                const safe = friendId.replace(/'/g, "''");
                idsToClean += `'${safe}',`;
            });
            if (idsToClean) {
                idsToClean = idsToClean.slice(0, -1);
                await sqliteService.executeNonQuery(`DELETE FROM ${linkTable} WHERE friend_id IN (${idsToClean})`);
            }
            let friendValues = '';
            let edgeValues = '';
            pairs.forEach((mutualIds, friendId) => {
                if (!friendId) {
                    return;
                }
                const safeFriendId = friendId.replace(/'/g, "''");
                friendValues += `('${safeFriendId}'),`;
                let collection = [];
                if (Array.isArray(mutualIds)) {
                    collection = mutualIds;
                } else if (mutualIds instanceof Set) {
                    collection = Array.from(mutualIds);
                }
                for (const mutual of collection) {
                    if (!mutual) {
                        continue;
                    }
                    const safeMutualId = String(mutual).replace(/'/g, "''");
                    edgeValues += `('${safeFriendId}', '${safeMutualId}'),`;
                }
            });
            if (friendValues) {
                friendValues = friendValues.slice(0, -1);
                await sqliteService.executeNonQuery(
                    `INSERT OR REPLACE INTO ${friendTable} (friend_id) VALUES ${friendValues}`
                );
            }
            if (edgeValues) {
                edgeValues = edgeValues.slice(0, -1);
                await sqliteService.executeNonQuery(
                    `INSERT OR REPLACE INTO ${linkTable} (friend_id, mutual_id) VALUES ${edgeValues}`
                );
            }
            await sqliteService.executeNonQuery('COMMIT');
        } catch (err) {
            await sqliteService.executeNonQuery('ROLLBACK');
            throw err;
        }
    },

    async updateMutualsForFriend(friendId, mutualIds) {
        if (!dbVars.userPrefix || !friendId) {
            return;
        }
        const friendTable = `${dbVars.userPrefix}_mutual_graph_friends`;
        const linkTable = `${dbVars.userPrefix}_mutual_graph_links`;
        const safeFriendId = friendId.replace(/'/g, "''");
        await sqliteService.executeNonQuery(
            `INSERT OR REPLACE INTO ${friendTable} (friend_id) VALUES ('${safeFriendId}')`
        );
        await sqliteService.executeNonQuery(`DELETE FROM ${linkTable} WHERE friend_id='${safeFriendId}'`);
        let edgeValues = '';
        for (const mutual of mutualIds) {
            if (!mutual) {
                continue;
            }
            const safeMutualId = String(mutual).replace(/'/g, "''");
            edgeValues += `('${safeFriendId}', '${safeMutualId}'),`;
        }
        if (edgeValues) {
            edgeValues = edgeValues.slice(0, -1);
            await sqliteService.executeNonQuery(
                `INSERT OR REPLACE INTO ${linkTable} (friend_id, mutual_id) VALUES ${edgeValues}`
            );
        }
    },

    async getMutualCountForAllUsers() {
        const mutualCountMap = new Map();
        if (!dbVars.userPrefix) {
            return mutualCountMap;
        }
        const linkTable = `${dbVars.userPrefix}_mutual_graph_links`;
        await sqliteService.execute((dbRow) => {
            const mutualId = dbRow[0];
            const count = dbRow[1];
            if (mutualId) {
                mutualCountMap.set(mutualId, count);
            }
        }, `SELECT mutual_id, COUNT(*) FROM ${linkTable} GROUP BY mutual_id`);
        return mutualCountMap;
    },

    /**
     * @param {string} friendId
     * @param {{ lastFetchedAt?: string; optedOut: boolean }} meta
     */
    async upsertMutualGraphMeta(friendId, { lastFetchedAt, optedOut }) {
        if (!dbVars.userPrefix || !friendId) {
            return;
        }
        const metaTable = `${dbVars.userPrefix}_mutual_graph_meta`;
        const escapedId = friendId.replace(/'/g, "''");
        const time = (lastFetchedAt || new Date().toISOString()).replace(/'/g, "''");
        const optedOutInt = optedOut ? 1 : 0;
        await sqliteService.executeNonQuery(
            `INSERT OR REPLACE INTO ${metaTable} (friend_id, last_fetched_at, opted_out) VALUES ('${escapedId}', '${time}', ${optedOutInt})`
        );
    },

    async bulkUpsertMutualGraphMeta(entries) {
        if (!dbVars.userPrefix || !entries || entries.size === 0) {
            return;
        }
        const metaTable = `${dbVars.userPrefix}_mutual_graph_meta`;
        let values = '';
        const now = new Date().toISOString();
        entries.forEach(({ optedOut }, friendId) => {
            if (!friendId) return;
            const escapedId = friendId.replace(/'/g, "''");
            const optedOutInt = optedOut ? 1 : 0;
            values += `('${escapedId}', '${now}', ${optedOutInt}),`;
        });
        if (values) {
            values = values.slice(0, -1);
            await sqliteService.executeNonQuery(
                `INSERT OR REPLACE INTO ${metaTable} (friend_id, last_fetched_at, opted_out) VALUES ${values}`
            );
        }
    },

    async getPopularGroups(limit = 20) {
        const results = [];
        if (!dbVars.userPrefix) {
            return results;
        }
        await sqliteService.execute(
            (dbRow) => {
                results.push({ groupId: dbRow[0], groupName: dbRow[1], uniqueFriends: dbRow[2] });
            },
            `SELECT g.group_id, MAX(g.group_name), COUNT(*) AS friends
            FROM ${dbVars.userPrefix}_mutual_graph_groups g
            JOIN ${dbVars.userPrefix}_friend_log_current f ON f.user_id = g.friend_id
            GROUP BY g.group_id
            ORDER BY friends DESC
            LIMIT @limit`,
            { '@limit': limit }
        );
        return results;
    },

    async getPopularGroupFriends(groupId) {
        const results = [];
        if (!dbVars.userPrefix) {
            return results;
        }
        await sqliteService.execute(
            (dbRow) => {
                results.push({ userId: dbRow[0], displayName: dbRow[1] });
            },
            `SELECT f.user_id, f.display_name
            FROM ${dbVars.userPrefix}_mutual_graph_groups g
            JOIN ${dbVars.userPrefix}_friend_log_current f ON f.user_id = g.friend_id
            WHERE g.group_id = @groupId
            ORDER BY f.display_name`,
            { '@groupId': groupId }
        );
        return results;
    },

    async getMutualGraphMeta() {
        const metaMap = new Map();
        if (!dbVars.userPrefix) {
            return metaMap;
        }
        const metaTable = `${dbVars.userPrefix}_mutual_graph_meta`;
        await sqliteService.execute((dbRow) => {
            const friendId = dbRow[0];
            if (friendId) {
                metaMap.set(friendId, {
                    lastFetchedAt: dbRow[1] || null,
                    optedOut: dbRow[2] === 1
                });
            }
        }, `SELECT friend_id, last_fetched_at, opted_out FROM ${metaTable}`);
        return metaMap;
    }
};

export { mutualGraph };
