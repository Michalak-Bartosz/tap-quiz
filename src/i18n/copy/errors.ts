import type { Locale } from '../index';
export type ProtocolErrorCode =
  | 'INVALID_NICKNAME'
  | 'INVALID_ROOM'
  | 'LOBBY_LOCKED'
  | 'ROOM_FULL'
  | 'NICK_DUPLICATE'
  | 'NICK_PROFANITY'
  | 'JOIN_REJECTED'
  | 'TEAM_SELECTION_REQUIRED'
  | 'SESSION_NOT_FOUND'
  | 'ROOM_NOT_FOUND'
  | 'MISSING_OR_INVALID_KEY'
  | 'HANDSHAKE_TIMEOUT'
  | 'INVALID_QUIZ_PACKAGE'
  | 'HOST_ENDED_EARLY'
  | 'PLAYER_KICKED';


export const protocolErrors: Record<Locale, Record<ProtocolErrorCode, string>> = {
  en: {
    INVALID_NICKNAME: 'Use a name between 2 and 20 characters.',
    INVALID_ROOM: 'That Room link is invalid. Ask the Host for a fresh link.',
    LOBBY_LOCKED: 'This Room has already started.',
    ROOM_FULL: 'This Room is full.',
    NICK_DUPLICATE: 'That name is already in this Room.',
    NICK_PROFANITY: 'Please choose a different name.',
    JOIN_REJECTED: 'The Host did not accept your request to join.',
    TEAM_SELECTION_REQUIRED: 'Choose a team before joining.',
    SESSION_NOT_FOUND: 'This player session has expired.',
    ROOM_NOT_FOUND: 'This Room is no longer available.',
    MISSING_OR_INVALID_KEY: 'This link is missing a valid security key. Ask the Host for the complete link.',
    HANDSHAKE_TIMEOUT: 'Could not reconnect yet. Check your connection, then try connecting again.',
    INVALID_QUIZ_PACKAGE: 'This quiz package is invalid or incomplete.',
    HOST_ENDED_EARLY: 'The Host has closed this Room.',
    PLAYER_KICKED: 'The Host removed you from this Room.',
  },
  pl: {
    INVALID_NICKNAME: 'Imię musi mieć od 2 do 20 znaków.',
    INVALID_ROOM: 'Link do pokoju jest nieprawidłowy. Poproś prowadzącego o nowy link.',
    LOBBY_LOCKED: 'Gra w tym pokoju już się rozpoczęła.',
    ROOM_FULL: 'Ten pokój jest pełny.',
    NICK_DUPLICATE: 'To imię jest już zajęte w tym pokoju.',
    NICK_PROFANITY: 'Wybierz inne imię.',
    JOIN_REJECTED: 'Prowadzący nie zaakceptował Twojej prośby o dołączenie.',
    TEAM_SELECTION_REQUIRED: 'Wybierz drużynę przed dołączeniem.',
    SESSION_NOT_FOUND: 'Sesja gracza wygasła.',
    ROOM_NOT_FOUND: 'Ten pokój nie jest już dostępny.',
    MISSING_OR_INVALID_KEY: 'Link nie zawiera prawidłowego klucza. Poproś prowadzącego o pełny link.',
    HANDSHAKE_TIMEOUT: 'Nie udało się ponownie połączyć. Sprawdź swoje połączenie i spróbuj ponownie.',
    INVALID_QUIZ_PACKAGE: 'Paczka quizu jest nieprawidłowa lub niekompletna.',
    HOST_ENDED_EARLY: 'Prowadzący zamknął ten pokój.',
    PLAYER_KICKED: 'Prowadzący usunął Cię z tego pokoju.',
  },
};

export const peerErrors: Record<Locale, Record<string, string>> = {
  en: {
    'browser-incompatible': 'This browser does not support the required WebRTC features.',
    disconnected: 'The signaling connection is closed. Try reconnecting.',
    'invalid-id': 'The Room ID is invalid.',
    'invalid-key': 'The signaling relay rejected the request.',
    network: 'Could not reach the signaling relays. Check your internet connection and try again.',
    'peer-unavailable': 'The Host could not be reached. Check the Room link and whether the Host is online.',
    'ssl-unavailable': 'A secure connection is unavailable. Check the HTTPS configuration.',
    'server-error': 'The signaling relay returned an error.',
    'socket-error': 'A signaling socket error occurred. Check your connection and try again.',
    'socket-closed': 'The signaling socket closed unexpectedly. Check your connection and try again.',
    'unavailable-id': 'This Room ID is already in use. Try creating the Room again.',
    webrtc: 'A direct connection could not be established. Check your network or TURN configuration.',
    'negotiation-failed': 'The connection could not be negotiated. Try reconnecting.',
    'connection-closed': 'The connection closed unexpectedly. Try reconnecting.',
    'not-open-yet': 'The connection is not ready yet. Try again in a moment.',
    'peer-connect': 'The Host was found but a connection could not be established, even through the relay. Check your network or try Wi-Fi.',
    'peer-connect-no-turn': 'The Host was found but a direct connection is blocked by your network (common on mobile data). Try Wi-Fi or ask the Host to enable a relay server.',
    'host-not-found': 'No Host answered in this Room. Check that the Room is still open and try again.',
    'host-not-found-relays': 'Could not reach the signaling relays, so the Host could not be found. Check your connection and try again.',
    offline: 'You seem to be offline. Turn on Wi-Fi or mobile data; TapQuiz reconnects as soon as the network is back.',
    // The Host screen does not try again by itself, unlike a Player's phone.
    'host-offline': 'You seem to be offline. Turn on Wi-Fi or mobile data and try again.',
    'message-too-big': 'The message is too large to send.',
  },
  pl: {
    'browser-incompatible': 'Ta przeglądarka nie obsługuje wymaganych funkcji WebRTC.',
    disconnected: 'Połączenie sygnalizacyjne jest zamknięte. Spróbuj połączyć się ponownie.',
    'invalid-id': 'Identyfikator pokoju jest nieprawidłowy.',
    'invalid-key': 'Przekaźnik sygnalizacyjny odrzucił żądanie.',
    network: 'Nie udało się połączyć z przekaźnikami sygnalizacyjnymi. Sprawdź połączenie z internetem i spróbuj ponownie.',
    'peer-unavailable': 'Nie można połączyć się z prowadzącym. Sprawdź link do pokoju i czy prowadzący jest online.',
    'ssl-unavailable': 'Połączenie szyfrowane jest niedostępne. Sprawdź konfigurację HTTPS.',
    'server-error': 'Przekaźnik sygnalizacyjny zwrócił błąd.',
    'socket-error': 'Wystąpił błąd gniazda sygnalizacyjnego. Sprawdź połączenie i spróbuj ponownie.',
    'socket-closed': 'Gniazdo sygnalizacyjne zostało nieoczekiwanie zamknięte. Sprawdź połączenie i spróbuj ponownie.',
    'unavailable-id': 'Ten identyfikator pokoju jest już używany. Spróbuj utworzyć pokój ponownie.',
    webrtc: 'Nie udało się nawiązać bezpośredniego połączenia. Sprawdź sieć lub konfigurację TURN.',
    'negotiation-failed': 'Nie udało się wynegocjować połączenia. Spróbuj połączyć się ponownie.',
    'connection-closed': 'Połączenie zostało nieoczekiwanie zamknięte. Spróbuj połączyć się ponownie.',
    'not-open-yet': 'Połączenie nie jest jeszcze gotowe. Spróbuj ponownie za chwilę.',
    'peer-connect': 'Znaleziono prowadzącego, ale nie udało się nawiązać połączenia nawet przez serwer pośredniczący. Sprawdź sieć lub spróbuj przez Wi-Fi.',
    'peer-connect-no-turn': 'Znaleziono prowadzącego, ale Twoja sieć blokuje bezpośrednie połączenie (częste w sieci komórkowej). Spróbuj przez Wi-Fi lub poproś prowadzącego o włączenie serwera pośredniczącego.',
    'host-not-found': 'Nikt nie odpowiedział w tym pokoju. Sprawdź, czy pokój jest nadal otwarty, i spróbuj ponownie.',
    'host-not-found-relays': 'Nie udało się połączyć z przekaźnikami sygnalizacyjnymi, więc nie można znaleźć prowadzącego. Sprawdź połączenie i spróbuj ponownie.',
    offline: 'Wygląda na to, że jesteś offline. Włącz Wi-Fi lub dane komórkowe; TapQuiz połączy się sam, gdy sieć wróci.',
    'host-offline': 'Wygląda na to, że jesteś offline. Włącz Wi-Fi lub dane komórkowe i spróbuj ponownie.',
    'message-too-big': 'Wiadomość jest zbyt duża, aby ją wysłać.',
  },
};

