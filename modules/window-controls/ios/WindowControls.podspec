Pod::Spec.new do |s|
  s.name           = 'WindowControls'
  s.version        = '1.0.0'
  s.summary        = 'Keeps PETTO clear of the iPad window controls'
  s.description    = 'Widens the top safe area by however far the iPadOS window controls reach.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,swift}"
end
