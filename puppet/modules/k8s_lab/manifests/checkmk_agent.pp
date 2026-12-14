# Checkmk agent (Linux, pull mode over TLS).
# Installs the agent package served by the Checkmk site on vik0.
# Registration is a one-time step done by hand, because it needs a secret
# that must not live in this (public) repo:
#   sudo cmk-agent-ctl register --hostname $(hostname) --server 10.0.0.44:8001 \
#     --site cmk --user agentreg --password <AGENTREG_SECRET> --trust-cert
class k8s_lab::checkmk_agent (
  String $version = '2.4.0p43',
  String $server  = 'http://10.0.0.44:8080/cmk',
) {
  $deb = "check-mk-agent_${version}-1_all.deb"

  exec { 'download-checkmk-agent':
    command => "curl -fsS -m 60 -o /var/cache/${deb} ${server}/check_mk/agents/${deb}",
    creates => "/var/cache/${deb}",
    path    => ['/usr/bin', '/bin'],
  }

  package { 'check-mk-agent':
    ensure   => installed,
    provider => 'dpkg',
    source   => "/var/cache/${deb}",
    require  => Exec['download-checkmk-agent'],
  }

  service { 'cmk-agent-ctl-daemon':
    ensure  => running,
    enable  => true,
    require => Package['check-mk-agent'],
  }
}
