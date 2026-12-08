import 'package:material_ui/material_ui.dart';

import 'auth/auth_service.dart';
import 'screens/dashboard_page.dart';
import 'screens/login_page.dart';

void main() {
  runApp(const AssignmentHub());
}

class AssignmentHub extends StatefulWidget {
  const AssignmentHub({super.key, this.authService});

  final AuthService? authService;

  @override
  State<AssignmentHub> createState() => _AssignmentHubState();
}

class _AssignmentHubState extends State<AssignmentHub> {
  late final AuthService _authService;
  AuthUser? _user;
  String? _startupError;
  String? _notice;
  bool _isCheckingSession = true;

  @override
  void initState() {
    super.initState();
    _authService = widget.authService ?? AuthService.forCurrentPlatform();
    _restoreSession();
  }

  @override
  void dispose() {
    _authService.close();
    super.dispose();
  }

  Future<void> _restoreSession() async {
    setState(() {
      _isCheckingSession = true;
      _startupError = null;
    });

    try {
      final user = await _authService.currentUser();
      if (!mounted) return;
      setState(() {
        _user = user;
        _isCheckingSession = false;
      });
    } on AuthException catch (error) {
      if (!mounted) return;
      setState(() {
        _startupError = error.message;
        _isCheckingSession = false;
      });
    }
  }

  Future<void> _login(String email, String password) async {
    final user = await _authService.login(email: email, password: password);
    if (!mounted) return;
    setState(() {
      _user = user;
      _notice = null;
    });
  }

  Future<void> _logout() async {
    try {
      await _authService.logout();
      if (!mounted) return;
      setState(() {
        _user = null;
        _notice = null;
      });
    } on AuthException catch (error) {
      if (!_authService.isWebClient && mounted) {
        setState(() {
          _user = null;
          _notice =
              'Signed out on this device. Server sign-out could not be confirmed: ${error.message}';
        });
        return;
      }
      rethrow;
    }
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'AssignmentHub',
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF3157D5),
        useMaterial3: true,
      ),
      home: _buildHome(),
    );
  }

  Widget _buildHome() {
    if (_isCheckingSession) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }

    if (_startupError != null) {
      return _SessionErrorPage(
        message: _startupError!,
        onRetry: _restoreSession,
        onContinueToLogin: () {
          setState(() {
            _startupError = null;
          });
        },
      );
    }

    final user = _user;
    if (user == null) {
      return LoginPage(onLogin: _login, notice: _notice);
    }

    return user.role == 'Teacher'
        ? TeacherDashboard(user: user, onLogout: _logout)
        : StudentDashboard(user: user, onLogout: _logout);
  }
}

class _SessionErrorPage extends StatelessWidget {
  const _SessionErrorPage({
    required this.message,
    required this.onRetry,
    required this.onContinueToLogin,
  });

  final String message;
  final VoidCallback onRetry;
  final VoidCallback onContinueToLogin;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.cloud_off_outlined, size: 52),
                const SizedBox(height: 16),
                const Text(
                  'Unable to check your session',
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 8),
                Text(message, textAlign: TextAlign.center),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: onRetry,
                  child: const Text('Try again'),
                ),
                TextButton(
                  onPressed: onContinueToLogin,
                  child: const Text('Continue to sign in'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
