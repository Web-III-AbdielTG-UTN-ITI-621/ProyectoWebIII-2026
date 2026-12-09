
import {
    createContext,
    useContext,
    useEffect,
    useState
} from 'react';

import {
    onAuthStateChanged
} from 'firebase/auth';

import { auth } from '../services/firebase';

import {
    getProfile
} from '../models/userModel';

import {
    listenToPushNotifications
} from '../services/pushNotifications';

const AuthContext = createContext(null);


export function AuthProvider({ children }) {

    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);

    const [profileError, setProfileError] =
        useState('');

    const [loading, setLoading] =
        useState(Boolean(auth));

    const [, setRevision] = useState(0);


    useEffect(() => {

        if (!auth) return undefined;

        let active = true;
        let version = 0;

        const unsubscribe = onAuthStateChanged(
            auth,

            async currentUser => {

                if (!active) return;

                const currentVersion = ++version;

                setLoading(true);
                setUser(currentUser);
                setProfile(null);
                setProfileError('');

                if (currentUser?.emailVerified) {

                    try {

                        const data = await getProfile();

                        if (
                            active &&
                            currentVersion === version
                        ) {
                            setProfile(data);
                        }

                    } catch (error) {

                        if (
                            active &&
                            currentVersion === version
                        ) {
                            setProfileError(error.message);
                        }
                    }
                }

                if (
                    active &&
                    currentVersion === version
                ) {
                    setLoading(false);
                }
            }
        );

        return () => {

            active = false;
            unsubscribe();

        };

    }, []);


    // Escuchar notificaciones de Firebase Messaging.

    useEffect(() => {

        if (
            !user?.uid ||
            !user.emailVerified ||
            profile?.active !== true
        ) {
            return;
        }

        let active = true;
        let unsubscribe = null;

        listenToPushNotifications()

            .then(stop => {

                if (active) {

                    unsubscribe = stop;

                } else {

                    stop();

                }
            })

            .catch(error => {

                console.warn(
                    'FCM no disponible:',
                    error.message
                );

            });

        return () => {

            active = false;
            unsubscribe?.();

        };

    }, [
        user?.uid,
        user?.emailVerified,
        profile?.active
    ]);


    async function refreshProfile() {

        const data = await getProfile();

        setProfile(data);
        setProfileError('');

        return data;
    }


    async function refreshSession() {

        if (!auth?.currentUser) return;

        await auth.currentUser.reload();

        await auth.currentUser.getIdToken(true);

        setUser(auth.currentUser);

        setRevision(value => value + 1);
    }


    return (

        <AuthContext.Provider value={{

            user,
            profile,
            profileError,
            loading,
            refreshProfile,
            refreshSession

        }}>

            {children}

        </AuthContext.Provider>

    );
}

export function useAuth() {

    return useContext(AuthContext);
}
