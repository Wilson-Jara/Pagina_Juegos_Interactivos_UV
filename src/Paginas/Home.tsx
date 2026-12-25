import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import FirebaseAuthButton from '../components/FirebaseAuthButton';
import { IconPlay, IconPlus, IconSearch } from '../components/UiIcons';
import { gameCatalog, type GameDefinition } from '../data/games';

type Game = GameDefinition;

const games = gameCatalog;

function GameArtwork({ game, compact = false }: { game: Game; compact?: boolean }) {
    return (
        <div className={`game-art ${game.artClass} ${compact ? 'game-art--compact' : ''}`} aria-hidden="true">
            <span className="game-art__stars" />
            <span className="game-art__glow" />
            <span className="game-art__mountain game-art__mountain--back" />
            <span className="game-art__mountain game-art__mountain--front" />
            <span className="game-art__cloud game-art__cloud--one" />
            <span className="game-art__city game-art__city--back" />
            <span className="game-art__city game-art__city--front" />
            <span className="game-art__pipe game-art__pipe--one" />
            <span className="game-art__pipe game-art__pipe--two" />
            <span className="game-art__ground" />
            <span className="game-art__title">FLAPPY<br />BIRD</span>
            <span className="game-art__lives"><i /><i /><i /></span>
            <span className="game-art__score">0</span>
            <span className="game-art__bird"><i /></span>
            {!compact && <span className="game-art__badge">{game.badge}</span>}
            <span className="game-art__frame" />
        </div>
    );
}

export default function Home() {
    const [selectedGameId, setSelectedGameId] = useState(games[0]?.id ?? '');
    const [query, setQuery] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const [time, setTime] = useState('');
    useEffect(() => {
        const tick = () => {
            const next = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
            setTime((prev) => (prev === next ? prev : next));
        };
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
    }, []);
    const selectedGame = games.find((game) => game.id === selectedGameId) ?? games[0];
    const normalizedQuery = query.trim().toLowerCase();
    const matchingGames = games.filter((game) => `${game.title} ${game.category}`.toLowerCase().includes(normalizedQuery));
    const shelfGames = matchingGames.filter((game) => game.id !== selectedGame?.id).slice(0, 5);
    const emptySlots = Math.max(0, 4 - shelfGames.length);

    return (
        <div className="console-home">
            <div className="console-backdrop" aria-hidden="true" />

            <div className="console-layer">
                <header className="console-topbar">
                    <div className="player-profile">
                        <FirebaseAuthButton variant="console" align="left" />
                    </div>
                    <div className="system-status" aria-label="Hora actual">
                        <i className="system-status__dot" aria-hidden="true" />
                        <span>{time}</span>
                    </div>
                    <div className={`console-search ${searchOpen ? 'is-open' : ''}`}>
                        {searchOpen && <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { setQuery(''); setSearchOpen(false); } }} placeholder="Buscar juego..." aria-label="Buscar juegos" />}
                        <button type="button" onClick={() => setSearchOpen((open) => !open)} aria-label={searchOpen ? 'Cerrar búsqueda' : 'Buscar juegos'}>
                            <IconSearch size={16} />
                            {!searchOpen && <span>Buscar</span>}
                        </button>
                    </div>
                </header>

                <main className="console-content">
                    <section className="home-shelf" aria-label="Juegos recientes">
                        {selectedGame ? (
                            <Link className="selected-game" to={selectedGame.route} aria-label={`Jugar ${selectedGame.title}`}>
                                <GameArtwork game={selectedGame} />
                                <div className="selected-game__footer">
                                    <div>
                                        <strong>{selectedGame.title}</strong>
                                        <span>{selectedGame.subtitle}</span>
                                    </div>
                                    <span className="selected-game__play">
                                        <span>JUGAR</span>
                                        <IconPlay size={12} />
                                    </span>
                                </div>
                            </Link>
                        ) : (
                            <div className="selected-game selected-game--empty">
                                <IconPlus size={28} />
                                <span>Añade un juego para comenzar</span>
                            </div>
                        )}

                        <div className="game-rail">
                            {shelfGames.map((game) => (
                                <button className="rail-game" key={game.id} type="button" onClick={() => setSelectedGameId(game.id)} aria-label={`Seleccionar ${game.title}`}>
                                    <GameArtwork game={game} compact />
                                    <span>{game.title}</span>
                                </button>
                            ))}
                            {Array.from({ length: emptySlots }).map((_, index) => (
                                <div className="rail-placeholder" key={`placeholder-${index}`}>
                                    <span><IconPlus size={15} /></span>
                                    <small>Próximo</small>
                                </div>
                            ))}
                        </div>
                    </section>

                </main>
            </div>
        </div>
    );
}
