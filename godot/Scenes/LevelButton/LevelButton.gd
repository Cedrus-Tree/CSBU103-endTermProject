extends NinePatchRect

@export var check_mark: TextureRect
@export var level_label: Label

var _level_number_str := "E"


func _ready() -> void:
	gui_input.connect(_on_gui_input)
	level_label.text = _level_number_str
	SignalManager.on_scores_changed.connect(_update_check_mark)
	_update_check_mark()


func _update_check_mark() -> void:
	check_mark.visible = ScoreSync.has_level_score(_level_number_str)


func set_level_number_str(level_number_str: String) -> void:
	_level_number_str = level_number_str


func _on_gui_input(event: InputEvent) -> void:
	if event.is_action_pressed("select"):
		SignalManager.on_level_selected.emit(_level_number_str)
