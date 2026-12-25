import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FIREBASE_ADMIN_USERNAME, isFirebaseConfigured } from '../lib/firebase';
import { useAdminAuth } from '../lib/auth';
import { IconLock, IconShield } from './UiIcons';

type FirebaseAuthButtonProps = {
    variant?: 'navbar' | 'console';
    align?: 'left' | 'right';
};

export default function FirebaseAuthButton({
    variant = 'navbar',
    align = 'right',
}: FirebaseAuthButtonProps) {
    const { user, isAdmin, signInAdmin, signOutAdmin } = useAdminAuth();
    const [open, setOpen] = useState(false);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!open) {
            return;
        }

        const handleOutsideClick = (event: MouseEvent): void => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, [open]);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
        event.preventDefault();
        setLoading(true);
        setMessage('Entrando...');

        try {
            await signInAdmin(username, password);
            setPassword('');
            setUsername('');
            setMessage('');
            setOpen(false);
        } catch (error) {
            if (error instanceof Error && error.message === 'INVALID_ADMIN_USERNAME') {
                setMessage('Usuario administrador no válido.');
            } else {
                setMessage('No se pudo iniciar sesión.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async (): Promise<void> => {
        await signOutAdmin();
        setOpen(false);
    };

    const buttonClassName = variant === 'console'
        ? `login-button ${isAdmin ? 'login-button--admin' : ''}`
        : `visual-login ${isAdmin ? 'visual-login--admin' : ''}`;

    return (
        <div ref={containerRef} className={`firebase-auth firebase-auth--${align}`}>
            <button
                className={buttonClassName}
                type="button"
                disabled={!isFirebaseConfigured}
                aria-expanded={open}
                onClick={() => setOpen((isOpen) => !isOpen)}
            >
                {variant === 'console' ? (
                    <>
                        <span className="login-button__icon">
                            {isAdmin ? <IconShield size={15} /> : <IconLock size={15} />}
                        </span>
                        <span>{isAdmin ? `Admin: ${FIREBASE_ADMIN_USERNAME}` : 'Acceso admin'}</span>
                    </>
                ) : (
                    <>
                        {isAdmin ? <IconShield size={15} /> : <IconLock size={15} />}
                        <span>{user ? FIREBASE_ADMIN_USERNAME : 'Admin'}</span>
                    </>
                )}
            </button>

            {open && (
                <div className="firebase-auth__popover">
                    {user ? (
                        <>
                            <strong>Sesión admin activa</strong>
                            <small>{FIREBASE_ADMIN_USERNAME} · Moderación habilitada</small>
                            <button
                                className="firebase-auth__submit firebase-auth__submit--logout"
                                type="button"
                                onClick={() => void handleLogout()}
                            >
                                Cerrar sesión
                            </button>
                        </>
                    ) : (
                        <form onSubmit={(event) => void handleSubmit(event)}>
                            <strong>Acceso de administrador</strong>
                            <input
                                type="text"
                                value={username}
                                onChange={(event) => setUsername(event.target.value)}
                                placeholder="Usuario"
                                autoComplete="username"
                                required
                            />
                            <input
                                type="password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                placeholder="Contraseña"
                                autoComplete="current-password"
                                required
                            />
                            <button className="firebase-auth__submit" type="submit" disabled={loading}>
                                {loading ? 'Entrando...' : 'Entrar'}
                            </button>
                            {message && <small className="firebase-auth__message">{message}</small>}
                        </form>
                    )}
                </div>
            )}
        </div>
    );
}
