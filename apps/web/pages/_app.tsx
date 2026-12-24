import "@/styles/app.scss";
import createEmotionCache from '@/utils/createEmotionCache';
import { CacheProvider } from '@emotion/react';
import CssBaseline from '@mui/material/CssBaseline';
import { createTheme, ThemeProvider } from "@mui/material/styles";
import type { AppProps } from 'next/app';
import Head from 'next/head';

// Client-side cache, shared for the whole session of the user in the browser.
const clientSideEmotionCache = createEmotionCache();

const theme = createTheme({
    palette: {
        mode: 'dark',
        primary: {
            main: '#edaf07',
            contrastText: '#1a1400',
        },
        secondary: {
            main: '#cccccc',
        },
        error: {
            main: '#f44336',
            light: '#ff9a8f',
        },
        divider: '#333333',
    },
    typography: {
        fontFamily: 'Noto Sans',
        h1: {
            fontSize: "2rem",
            lineHeight: 1.15,
            fontWeight: 500
        },
        h2: {
            fontSize: "1.15em",
            lineHeight: "1.4em",
            fontWeight: 300
        },
        body1: {
            fontSize: '.95em',
            lineHeight: "1.4em",
            fontWeight: 400
        },
        body2: {
            lineHeight: "1.4em",
            fontWeight: 400
        }
    },
    components: {
        MuiPaper: {
            styleOverrides: {
                outlined: { backgroundColor: '#1f1f1f', borderRadius: 8 }
            }
        },
        MuiTooltip: {
            defaultProps: {
                arrow: true,
                enterDelay: 0,
                placement: "top",
            }
        },
        MuiTabs: {
            styleOverrides: {
                root: {
                    backgroundColor: 'transparent'
                }
            }
        },
        MuiTab: {
            styleOverrides: {
                root: {
                    backgroundColor: 'rgba(0, 0, 0, 0.1)',
                }
            }
        },
        MuiButton: {
            defaultProps: {
                variant: 'outlined'
            },
            styleOverrides: {
                root: {
                    textTransform: 'none',
                    fontWeight: 500,
                    whiteSpace: 'nowrap',
                }
            }
        },
        MuiAlert: {
            styleOverrides: {
                root: {
                    alignItems: 'center',
                    border: '1px solid',
                    color: '#d6d6d6',
                    fontSize: 15,
                    '&.MuiAlert-colorWarning': { backgroundColor: '#2e270f', borderColor: '#6b5514', '& .MuiAlert-icon': { color: '#edaf07' } },
                    '&.MuiAlert-colorError': { backgroundColor: '#2c1a18', borderColor: '#7a3b36', '& .MuiAlert-icon': { color: '#ff9a8f' } },
                    '&.MuiAlert-colorSuccess': { backgroundColor: '#16261b', borderColor: '#2f5a3d', '& .MuiAlert-icon': { color: '#7fd99a' } },
                    '&.MuiAlert-colorInfo': { backgroundColor: '#15222c', borderColor: '#33566e', '& .MuiAlert-icon': { color: '#9cc7e6' } }
                },
                message: { minWidth: 0 },
                action: { alignItems: 'center', paddingTop: 0 }
            }
        },
        MuiAlertTitle: {
            styleOverrides: {
                root: { color: '#f4f4f4', fontSize: 16, fontWeight: 500, marginBottom: 2 }
            }
        },
        MuiDialog: {
            styleOverrides: {
                paper: { backgroundColor: '#1f1f1f', backgroundImage: 'none', border: '1px solid #333333' }
            }
        },
        MuiModal: {
            styleOverrides: {
                backdrop: {
                    backdropFilter: 'none',
                    backgroundColor: 'rgba(0,0,0,0.7)'
                }
            }
        }
    }
});

export default function App({
    Component,
    pageProps,
    emotionCache = clientSideEmotionCache
}: AppProps & { readonly emotionCache?: any }) {
    return (
        <CacheProvider value={emotionCache}>
            <Head>
                <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=0" />
                <meta name="viewport" content="initial-scale=1, width=device-width" />
                <meta name="HandheldFriendly" content="True" />
                <meta name="mobile-web-app-capable" content="yes" />
                <meta name="MobileOptimized" content="320" />
                <style>{`:root { color-scheme: dark; }`}</style>
            </Head>
            <ThemeProvider theme={theme}>
                <CssBaseline  />
                <Component {...pageProps} />
            </ThemeProvider>
        </CacheProvider>
    )
}
