import { createDefaultGroupRef } from '../groupTransforms';

describe('createDefaultGroupRef', () => {
    it('creates object with defaults including myMember', () => {
        const ref = createDefaultGroupRef({});
        expect(ref.id).toBe('');
        expect(ref.name).toBe('');
        expect(ref.myMember).toBeDefined();
        expect(ref.myMember.roleIds).toEqual([]);
        expect(ref.roles).toEqual([]);
    });

    it('keeps cached groups distinct before the membership list supplies groupId', () => {
        const groups = [
            { id: 'grp_a', name: 'Alpha' },
            { id: 'grp_b', name: 'Bravo' }
        ].map(createDefaultGroupRef);

        expect(groups.map((group) => group.groupId)).toEqual(['grp_a', 'grp_b']);
    });

    it('spreads json over defaults', () => {
        const ref = createDefaultGroupRef({
            id: 'grp_123',
            name: 'Test Group'
        });
        expect(ref.id).toBe('grp_123');
    });
});
