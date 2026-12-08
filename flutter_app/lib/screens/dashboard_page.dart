import 'package:material_ui/material_ui.dart';

import '../auth/auth_service.dart';

class TeacherDashboard extends StatelessWidget {
  const TeacherDashboard({
    super.key,
    required this.user,
    required this.onLogout,
  });

  final AuthUser user;
  final Future<void> Function() onLogout;

  @override
  Widget build(BuildContext context) {
    return _RoleDashboard(
      user: user,
      title: 'Teacher Dashboard',
      subtitle: 'Manage your classrooms and assignments.',
      items: const [
        _DashboardItem(
          icon: Icons.class_outlined,
          title: 'My Classrooms',
          description: 'Create and manage your classrooms.',
        ),
        _DashboardItem(
          icon: Icons.assignment_outlined,
          title: 'Assignments',
          description: 'Create assignments and review submissions.',
        ),
      ],
      onLogout: onLogout,
    );
  }
}

class StudentDashboard extends StatelessWidget {
  const StudentDashboard({
    super.key,
    required this.user,
    required this.onLogout,
  });

  final AuthUser user;
  final Future<void> Function() onLogout;

  @override
  Widget build(BuildContext context) {
    return _RoleDashboard(
      user: user,
      title: 'Student Dashboard',
      subtitle: 'Access your classrooms and assignments.',
      items: const [
        _DashboardItem(
          icon: Icons.assignment_outlined,
          title: 'My Assignments',
          description: 'View assignments and track your work.',
        ),
        _DashboardItem(
          icon: Icons.class_outlined,
          title: 'My Classrooms',
          description: 'Access your enrolled classrooms.',
        ),
      ],
      onLogout: onLogout,
    );
  }
}

class _RoleDashboard extends StatefulWidget {
  const _RoleDashboard({
    required this.user,
    required this.title,
    required this.subtitle,
    required this.items,
    required this.onLogout,
  });

  final AuthUser user;
  final String title;
  final String subtitle;
  final List<_DashboardItem> items;
  final Future<void> Function() onLogout;

  @override
  State<_RoleDashboard> createState() => _RoleDashboardState();
}

class _RoleDashboardState extends State<_RoleDashboard> {
  bool _isLoggingOut = false;
  String? _errorMessage;

  Future<void> _logout() async {
    if (_isLoggingOut) return;
    setState(() {
      _isLoggingOut = true;
      _errorMessage = null;
    });
    try {
      await widget.onLogout();
    } on AuthException catch (error) {
      if (!mounted) return;
      setState(() {
        _errorMessage = error.message;
        _isLoggingOut = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('AssignmentHub'),
        backgroundColor: const Color(0xFF3157D5),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            tooltip: 'Logout',
            onPressed: _isLoggingOut ? null : _logout,
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.school, size: 75, color: Color(0xFF3157D5)),
                const SizedBox(height: 20),
                Text(
                  'Welcome, ${widget.user.name}!',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 25,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  widget.title,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 8),
                Text(widget.subtitle, textAlign: TextAlign.center),
                const SizedBox(height: 24),
                for (final item in widget.items)
                  Card(
                    child: ListTile(
                      leading: Icon(item.icon),
                      title: Text(item.title),
                      subtitle: Text(item.description),
                    ),
                  ),
                if (_errorMessage != null) ...[
                  const SizedBox(height: 12),
                  Text(
                    _errorMessage!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                    textAlign: TextAlign.center,
                  ),
                ],
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: _isLoggingOut ? null : _logout,
                  icon: _isLoggingOut
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.logout),
                  label: Text(_isLoggingOut ? 'Signing out...' : 'Logout'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _DashboardItem {
  const _DashboardItem({
    required this.icon,
    required this.title,
    required this.description,
  });

  final IconData icon;
  final String title;
  final String description;
}
