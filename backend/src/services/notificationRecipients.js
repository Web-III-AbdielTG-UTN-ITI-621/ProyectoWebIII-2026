
import { db } from '../config/firebase.js';

import {
    canonicalCampus
} from '../validators/campusCatalog.js';

import {
    staffFields
} from '../validators/periodRules.js';

export async function getStaffRecipients(
    tx,
    period,
    campus,
    field
) {

    const site = canonicalCampus(campus);
    const role = staffFields[field];

    if (!site || !role || !period) {
        return [];
    }

    const ids = [
        ...new Set(period.staff?.[site]?.[field] || [])
    ];

    const recipients = [];

    for (const uid of ids) {

        const snapshot = await tx.get(
            db.collection('users').doc(uid)
        );

        if (!snapshot.exists) continue;

        const profile = snapshot.data();

        if (
            profile.active === true &&
            profile.role === role
        ) {
            recipients.push({
                uid,
                role
            });
        }
    }

    return recipients;
}

export async function getAdministratorRecipients(tx) {

    const snapshot = await tx.get(
        db.collection('users')
            .where('role', '==', 'administrator')
    );

    return snapshot.docs
        .filter(doc => doc.data().active === true)
        .map(doc => ({
            uid: doc.id,
            role: 'administrator'
        }));
}
