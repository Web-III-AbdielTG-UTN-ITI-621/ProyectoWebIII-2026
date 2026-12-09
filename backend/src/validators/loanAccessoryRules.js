
export const ACCESSORY_NAMES = {
    charger: 'Cargador',
    case: 'Estuche',
    mouse: 'Mouse'
};

const keys = Object.keys(ACCESSORY_NAMES);

const fail = (message, status = 400) =>
    Object.assign(new Error(message), { status });

export function normalizeAccessories(input) {
    return Object.fromEntries(
        keys.map(key => [key, input?.[key] === true])
    );
}

export function validateAccessories(input) {

    if (
        !input ||
        typeof input !== 'object' ||
        Array.isArray(input)
    ) {
        throw fail('Debes confirmar los accesorios.');
    }

    for (const key of keys) {
        if (typeof input[key] !== 'boolean') {
            throw fail(
                `Confirma el estado de: ${ACCESSORY_NAMES[key]}.`
            );
        }
    }

    return normalizeAccessories(input);
}

export function validateDeliveryAccessories(
    input,
    inventoryAccessories
) {

    const delivered = validateAccessories(input);

    const registered =
        normalizeAccessories(inventoryAccessories);

    if (!delivered.charger) {
        throw fail(
            'No se puede entregar un equipo sin cargador.'
        );
    }

    for (const key of keys) {
        if (delivered[key] !== registered[key]) {
            throw fail(
                `El accesorio ${ACCESSORY_NAMES[key]} no coincide con el inventario.`
            );
        }
    }

    return delivered;
}

export function compareReturnAccessories(
    deliveredInput,
    returnedInput
) {

    const returned = validateAccessories(returnedInput);

    // Los préstamos anteriores no tienen una
    // confirmación de accesorios entregados.

    if (!deliveredInput) {
        return {
            delivered: null,
            returned,
            missing: [],
            missingNames: [],
            verified: false
        };
    }

    const delivered = validateAccessories(deliveredInput);

    const missing = keys.filter(
        key => delivered[key] && !returned[key]
    );

    return {
        delivered,
        returned,
        missing,
        missingNames: missing.map(
            key => ACCESSORY_NAMES[key]
        ),
        verified: true
    };
}
