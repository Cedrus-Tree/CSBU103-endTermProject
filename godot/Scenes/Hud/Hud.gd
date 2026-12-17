extends Control

@export var level_label: Label
@export var moves_label: Label
@export var best_label: Label


func _ready() -> void:
	SignalManager.on_new_game.connect(_on_new_game)
	SignalManager.on_move_made.connect(_on_move_made)
	SignalManager.on_level_completed.connect(_on_level_completed)
	SignalManager.on_scores_changed.connect(_on_scores_changed)


func _on_move_made(moves: int) -> void:
	moves_label.text = str(moves)


func _on_new_game(level_number_str: String) -> void:
	level_label.text = level_number_str
	_update_best(level_number_str)
	_on_move_made(0)
	show()


func _on_level_completed(level_number_str: String, _moves: int, _is_best: bool) -> void:
	_update_best(level_number_str)


func _on_scores_changed() -> void:
	_update_best(level_label.text)


func _update_best(level_number_str: String) -> void:
	if ScoreSync.has_level_score(level_number_str):
		best_label.text = str(ScoreSync.get_level_best_score(level_number_str))
	else:
		best_label.text = "-"
